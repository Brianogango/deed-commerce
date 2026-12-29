import { createHmac } from "node:crypto";

import { revalidateTag } from "next/cache";

import { forgetSharedCatalogue } from "@/lib/erp/client";
import { SIGNATURE_HEADER, signatureHeader } from "@/lib/erp/signature";
import { revalidateStore } from "@/lib/revalidate";

/**
 * Refreshing cached pages when the shop runs as several copies.
 *
 * The shop can run as more than one process on the server (scripts/shop-processes.sh), each
 * on its own port behind Nginx. Each copy keeps its own cache, and expiring a tag only
 * reaches the copy that was asked (Next.js: "revalidation events are local by default").
 * So the copy that hears of a change (an ERP webhook, a review being published) does it
 * here and then tells the others, which do the same through /api/internal/refresh.
 *
 * With one copy (SHOP_PORTS not set) nothing is sent and this is the old behaviour.
 */

/** Correctness over speed: after a price change, no one should be served the old price. */
const EXPIRE_NOW = { expire: 0 };

export type Refresh = {
  /** Cache tags to expire (CACHE_TAGS in lib/erp/client.ts). */
  tags: string[];
  /** Store pages to refresh by path, as revalidateStore takes them. */
  paths: Array<[path: string, type?: "page" | "layout"]>;
  /** Drop the catalogue this copy is holding in memory. */
  catalogue: boolean;
};

export const PEER_PATH = "/api/internal/refresh";
const LIMITS = { tags: 600, paths: 50, length: 300 };

/** Do the refresh in this copy only. */
export function refreshHere(r: Refresh): void {
  if (r.catalogue) forgetSharedCatalogue();
  for (const tag of r.tags) revalidateTag(tag, EXPIRE_NOW);
  for (const [path, type] of r.paths) revalidateStore(path, type);
}

/** Expire cache tags now, in every copy of the shop. `catalogue` also drops the catalogue held in memory. */
export function expireTags(tags: string[], opts: { catalogue?: boolean } = {}): void {
  const r: Refresh = { tags, paths: [], catalogue: opts.catalogue === true };
  refreshHere(r);
  tellPeers(r);
}

/** Refresh a cached store page (both languages) in every copy of the shop. */
export function refreshStorePage(path: string, type?: "page" | "layout"): void {
  const r: Refresh = { tags: [], paths: [[path, type]], catalogue: false };
  refreshHere(r);
  tellPeers(r);
}

// ── the other copies ────────────────────────────────────────────────────────

type Env = Record<string, string | undefined>;

/** The other copies of the shop on this server: every port in SHOP_PORTS except this copy's own. */
export function peerOrigins(env: Env = process.env): string[] {
  const own = String(env.PORT ?? "").trim();
  const ports = String(env.SHOP_PORTS ?? "").split(",").map((p) => p.trim()).filter((p) => /^\d{2,5}$/.test(p));
  return [...new Set(ports)].filter((p) => p !== own).map((p) => `http://127.0.0.1:${p}`);
}

/** The key the copies sign their notes to each other with: made from the ERP webhook secret, but not that secret. */
export function peerSecret(env: Env = process.env): string | undefined {
  const secret = env.ERP_WEBHOOK_SECRET;
  return secret ? createHmac("sha256", secret).update("deed-shop:peer-refresh").digest("hex") : undefined;
}

/** What a copy accepts from another: only strings of sane length, a bounded number of them. Null = not a refresh. */
export function parseRefresh(body: unknown): Refresh | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const ok = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= LIMITS.length;
  if (!Array.isArray(b.tags) || !Array.isArray(b.paths)) return null;
  if (b.tags.length > LIMITS.tags || b.paths.length > LIMITS.paths) return null;
  if (!b.tags.every(ok)) return null;
  const paths: Refresh["paths"] = [];
  for (const p of b.paths) {
    if (!Array.isArray(p) || !ok(p[0]) || !p[0].startsWith("/")) return null;
    if (p[1] !== undefined && p[1] !== null && p[1] !== "page" && p[1] !== "layout") return null;
    paths.push([p[0], p[1] ?? undefined]);
  }
  return { tags: b.tags, paths, catalogue: b.catalogue === true };
}

// Everything one request asks for goes to the others as one note.
let waiting: Refresh | null = null;

function tellPeers(r: Refresh): void {
  if (!peerOrigins().length) return;
  if (!waiting) {
    waiting = { tags: [], paths: [], catalogue: false };
    setTimeout(() => void sendToPeers(), 0);
  }
  waiting.tags.push(...r.tags);
  waiting.paths.push(...r.paths);
  waiting.catalogue ||= r.catalogue;
}

async function sendToPeers(): Promise<void> {
  const r = waiting;
  waiting = null;
  if (!r) return;
  const secret = peerSecret();
  if (!secret) {
    console.warn("[refresh] the other copies were not told: ERP_WEBHOOK_SECRET is not set");
    return;
  }
  const note: Refresh = { tags: [...new Set(r.tags)].slice(0, LIMITS.tags), paths: r.paths.slice(0, LIMITS.paths), catalogue: r.catalogue };
  const raw = JSON.stringify(note);
  const headers = { "Content-Type": "application/json", [SIGNATURE_HEADER]: signatureHeader(secret, Math.floor(Date.now() / 1000), raw) };
  await Promise.all(
    peerOrigins().map(async (origin) => {
      try {
        const res = await fetch(`${origin}${PEER_PATH}`, { method: "POST", headers, body: raw, cache: "no-store", signal: AbortSignal.timeout(5000) });
        if (!res.ok) console.warn(`[refresh] ${origin} answered ${res.status}; it catches up when its pages next expire`);
      } catch (e) {
        // A copy that is restarting has an empty cache anyway; one that is stuck catches up as its pages expire.
        console.warn(`[refresh] ${origin} was not reached: ${e instanceof Error ? e.message : e}`);
      }
    }),
  );
}
