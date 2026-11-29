import { createHmac, timingSafeEqual } from "node:crypto";

import { absoluteUrl } from "./site";

/**
 * Signed links to customer photos for ERP staff (trade-in inspection, return
 * checks). Valid for 30 days, signed with the webhook secret the store and ERP
 * already share. Customers see their own photos through their session.
 */
const TTL_S = 30 * 86_400;

function secret(): string {
  return process.env.ERP_WEBHOOK_SECRET ?? (process.env.SITE_ENV === "production" ? "" : "development-only-upload-secret");
}

function sign(id: string, exp: number): string {
  return createHmac("sha256", secret()).update(`upload:${id}:${exp}`).digest("hex");
}

export function signedUploadUrl(id: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + TTL_S;
  return absoluteUrl(`/api/uploads/${id}?exp=${exp}&sig=${sign(id, exp)}`);
}

export function verifyUploadSignature(id: string, exp: string | null, sig: string | null, now = Date.now()): boolean {
  if (!exp || !sig || !secret() || !/^[0-9a-f]{64}$/.test(sig)) return false;
  const e = Number(exp);
  if (!Number.isInteger(e) || e < Math.floor(now / 1000)) return false;
  const a = Buffer.from(sign(id, e), "hex");
  const b = Buffer.from(sig, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
