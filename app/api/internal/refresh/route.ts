import { after } from "next/server";

import { getProducts } from "@/lib/erp/client";
import { SIGNATURE_HEADER, verifySignature } from "@/lib/erp/signature";
import { parseRefresh, peerSecret, refreshHere } from "@/lib/refresh";

/**
 * One copy of the shop telling this copy to refresh its cache (lib/refresh.ts). Only another copy on
 * this server can call it:
 *  - the note is signed with a key made from the ERP webhook secret, and is good for five minutes;
 *  - anything that came through Nginx is turned away. Nginx adds X-Real-IP to every request it passes on,
 *    and adds the caller's address to X-Forwarded-For; the copies call each other directly on 127.0.0.1,
 *    so they carry no X-Real-IP, and the only address in X-Forwarded-For is this machine's own (Next.js
 *    fills that header in itself, from the connection).
 * The answer never says why a request was refused.
 */
const THIS_MACHINE = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function cameThroughNginx(headers: Headers): boolean {
  if (headers.has("x-real-ip")) return true;
  const chain = (headers.get("x-forwarded-for") ?? "").split(",").map((a) => a.trim()).filter(Boolean);
  return chain.some((address) => !THIS_MACHINE.has(address));
}

export async function POST(request: Request) {
  const raw = await request.text();
  const viaProxy = cameThroughNginx(request.headers);
  const check = verifySignature(request.headers.get(SIGNATURE_HEADER), raw, peerSecret());
  if (viaProxy || !check.ok) return new Response(null, { status: 404 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const refresh = parseRefresh(body);
  if (!refresh) return new Response(null, { status: 400 });
  refreshHere(refresh);
  // Read the changed catalogue now, so this copy's next customer does not wait for it.
  if (refresh.catalogue) after(() => getProducts().then(() => undefined, () => undefined));
  console.info(`[refresh] told by another copy: ${refresh.tags.length} tags, ${refresh.paths.length} pages${refresh.catalogue ? ", catalogue" : ""}`);
  return Response.json({ ok: true });
}
