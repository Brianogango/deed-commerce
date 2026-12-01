import "server-only";

import { db } from "../db";
import { sendSms } from "../sms";
import { codesMatch, hashCode, newCode } from "./tokens";

/** §12: codes expire in 10 minutes and allow 5 tries. §9: rate limits per phone and per IP. */
export const CODE_TTL_MS = 10 * 60_000;
export const MAX_ATTEMPTS = 5;
export const PHONE_LIMIT = { count: 3, windowMs: 15 * 60_000 };
export const IP_LIMIT = { count: 10, windowMs: 60 * 60_000 };
export const RESEND_AFTER_MS = 45_000;

export type RequestCodeResult = { ok: true; resendAt: number } | { ok: false; reason: "rate_limited"; retryAt: number };

export async function requestCode(phone: string, ip: string | null, purpose: "SIGN_IN" | "RECYCLED_NUMBER_CHECK" | "PAYOUT_NUMBER" = "SIGN_IN"): Promise<RequestCodeResult> {
  const now = Date.now();
  const [byPhone, byIp] = await Promise.all([
    db.otpCode.findMany({ where: { phone, createdAt: { gte: new Date(now - PHONE_LIMIT.windowMs) } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    ip ? db.otpCode.count({ where: { ip, createdAt: { gte: new Date(now - IP_LIMIT.windowMs) } } }) : Promise.resolve(0),
  ]);
  if (byPhone.length >= PHONE_LIMIT.count) {
    return { ok: false, reason: "rate_limited", retryAt: byPhone[0]!.createdAt.getTime() + PHONE_LIMIT.windowMs };
  }
  if (byIp >= IP_LIMIT.count) return { ok: false, reason: "rate_limited", retryAt: now + IP_LIMIT.windowMs };

  const code = newCode();
  // A new code cancels the old ones.
  await db.otpCode.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: new Date(now) } });
  await db.otpCode.create({
    data: { phone, codeHash: hashCode(phone, code), purpose, expiresAt: new Date(now + CODE_TTL_MS), ip, maxAttempts: MAX_ATTEMPTS },
  });
  const text =
    purpose === "PAYOUT_NUMBER"
      ? `${code} confirms this number for Deed Xpress agent payouts. It expires in 10 minutes. Deed staff will never ask for it.`
      : `${code} is your Deed sign-in code. It expires in 10 minutes. Deed staff will never ask for it.`;
  await sendSms(phone, text, { code });
  return { ok: true, resendAt: now + RESEND_AFTER_MS };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "wrong" | "expired" | "locked"; triesLeft?: number };

/** Checks the latest code sent to this number; with a purpose, only a code sent for that purpose counts (by default, any sign-in code, never a payout check). */
export async function verifyCode(phone: string, code: string, purpose?: "SIGN_IN" | "RECYCLED_NUMBER_CHECK" | "PAYOUT_NUMBER"): Promise<VerifyResult> {
  const row = await db.otpCode.findFirst({ where: { phone, consumedAt: null, purpose: purpose ?? { not: "PAYOUT_NUMBER" } }, orderBy: { createdAt: "desc" } });
  if (!row || row.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };
  if (row.attempts >= row.maxAttempts) return { ok: false, reason: "locked" };

  const attempts = row.attempts + 1;
  const match = /^\d{6}$/.test(code) && codesMatch(row.codeHash, hashCode(phone, code));
  if (!match) {
    await db.otpCode.update({ where: { id: row.id }, data: { attempts } });
    return attempts >= row.maxAttempts ? { ok: false, reason: "locked" } : { ok: false, reason: "wrong", triesLeft: row.maxAttempts - attempts };
  }
  await db.otpCode.update({ where: { id: row.id }, data: { attempts, consumedAt: new Date() } });
  return { ok: true };
}
