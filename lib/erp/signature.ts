import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed ERP webhooks (§2, §11).
 *
 * Header: `X-Deed-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256>`
 * Signed payload: `${t}.${rawBody}` with ERP_WEBHOOK_SECRET.
 *
 * The timestamp stops an old, captured request from being replayed later.
 */

export const SIGNATURE_HEADER = "x-deed-signature";
export const TOLERANCE_SECONDS = 300;

export type SignatureCheck = { ok: true; timestamp: number } | { ok: false; reason: string };

export function sign(secret: string, timestamp: number, rawBody: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

export function signatureHeader(secret: string, timestamp: number, rawBody: string): string {
  return `t=${timestamp},v1=${sign(secret, timestamp, rawBody)}`;
}

export function verifySignature(
  header: string | null,
  rawBody: string,
  secret: string | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): SignatureCheck {
  if (!secret) return { ok: false, reason: "webhook secret is not configured" };
  if (!header) return { ok: false, reason: "missing signature" };

  const parts = new Map<string, string[]>();
  for (const piece of header.split(",")) {
    const [k, v] = piece.trim().split("=", 2);
    if (!k || !v) continue;
    parts.set(k, [...(parts.get(k) ?? []), v]);
  }
  const t = Number(parts.get("t")?.[0]);
  const candidates = parts.get("v1") ?? [];
  if (!Number.isInteger(t) || candidates.length === 0) return { ok: false, reason: "malformed signature" };
  if (Math.abs(nowSeconds - t) > TOLERANCE_SECONDS) return { ok: false, reason: "signature timestamp outside tolerance" };

  const expected = Buffer.from(sign(secret, t, rawBody), "hex");
  // Several v1 values are allowed so the ERP can rotate secrets without downtime.
  const match = candidates.some((c) => {
    if (!/^[0-9a-f]+$/i.test(c)) return false;
    const given = Buffer.from(c, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  return match ? { ok: true, timestamp: t } : { ok: false, reason: "signature does not match" };
}
