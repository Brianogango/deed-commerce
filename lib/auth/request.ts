import "server-only";

import { headers } from "next/headers";

export async function requestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  return { ip: clientIp(h), userAgent: h.get("user-agent") };
}

/**
 * The visitor's address, for rate limits. The store runs behind nginx with
 * `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`, which keeps whatever the
 * visitor sent and adds the address nginx saw at the end. Only the entries our own proxies added
 * can be trusted, so the address is read from the right: TRUSTED_PROXY_HOPS (default 1) entries
 * in. The left-most entry is whatever the visitor chose to send.
 */
export function clientIp(h: Headers, hops = Number(process.env.TRUSTED_PROXY_HOPS ?? 1)): string | null {
  const chain = (h.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const n = Number.isInteger(hops) && hops > 0 ? hops : 1;
  if (chain.length) return chain[Math.max(0, chain.length - n)] ?? null;
  return h.get("x-real-ip")?.trim() || null;
}

/** Only same-site paths are allowed as a post-sign-in destination. */
export function safeNext(raw: unknown, fallback = "/account"): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // Browsers drop tabs and newlines from addresses and read "\" as "/", so "/<tab>/evil.example"
  // would become "//evil.example": none of them may appear anywhere in the path.
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  const path = raw.slice(0, 300);
  // Belt and braces: it must still be on this site once resolved the way a browser would.
  const base = "https://same.invalid";
  try {
    if (new URL(path, base).origin !== base) return fallback;
  } catch {
    return fallback;
  }
  return path;
}

/** Signing in on the way to paying (from checkout), so the sign-in pages can say so. */
export function isCheckout(next: string): boolean {
  return /^\/(sw\/)?checkout(\/|\?|$)/.test(next);
}
