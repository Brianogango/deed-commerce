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

export type OtpPurpose = "SIGN_IN" | "RECYCLED_NUMBER_CHECK" | "PAYOUT_NUMBER" | "BUSINESS_SIGN_UP" | "BUSINESS_PASSWORD_RESET" | "PHONE_CHANGE" | "REAUTH" | "BUSINESS_PHONE_CHANGE";

const SMS_TEXT: Record<OtpPurpose, (code: string) => string> = {
  SIGN_IN: (c) => `${c} is your Deed sign-in code. It expires in 10 minutes. Deed staff will never ask for it.`,
  RECYCLED_NUMBER_CHECK: (c) => `${c} is your Deed sign-in code. It expires in 10 minutes. Deed staff will never ask for it.`,
  PAYOUT_NUMBER: (c) => `${c} confirms this number for Deed Xpress agent payouts. It expires in 10 minutes. Deed staff will never ask for it.`,
  BUSINESS_SIGN_UP: (c) => `${c} confirms your phone for your Deed Business registration. It expires in 10 minutes. Deed staff will never ask for it.`,
  PHONE_CHANGE: (c) => `${c} confirms this as the new number on your Deed account. It expires in 10 minutes. Deed staff will never ask for it.`,
  REAUTH: (c) => `${c} is your Deed security code, to change a setting on your account. It expires in 10 minutes. If this isn't you, don't share it.`,
  BUSINESS_PHONE_CHANGE: (c) => `${c} confirms this number for your Deed Business account. It expires in 10 minutes. Deed staff will never ask for it.`,
  BUSINESS_PASSWORD_RESET: (c) => `${c} resets your Deed Business password. It expires in 10 minutes. If you didn't ask for this, ignore it. Deed staff will never ask for it.`,
};

export type RequestCodeResult = { ok: true; resendAt: number } | { ok: false; reason: "rate_limited"; retryAt: number };

export async function requestCode(phone: string, ip: string | null, purpose: OtpPurpose = "SIGN_IN"): Promise<RequestCodeResult> {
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
  await sendSms(phone, SMS_TEXT[purpose](code), { code });
  return { ok: true, resendAt: now + RESEND_AFTER_MS };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "wrong" | "expired" | "locked"; triesLeft?: number };

/**
 * Checks the latest code sent to this number; with a purpose, only a code sent for that purpose counts.
 * By default only shop sign-in codes count: a payout check or a business code never signs anyone in.
 */
export async function verifyCode(phone: string, code: string, purpose?: OtpPurpose): Promise<VerifyResult> {
  const row = await db.otpCode.findFirst({ where: { phone, consumedAt: null, purpose: purpose ?? { in: ["SIGN_IN", "RECYCLED_NUMBER_CHECK"] } }, orderBy: { createdAt: "desc" } });
  if (!row || row.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };
  if (row.attempts >= row.maxAttempts) return { ok: false, reason: "locked" };

  // Claim one try before comparing, in a single conditional update. Reading the count and writing
  // count + 1 afterwards let a burst of parallel guesses all see "0 tries used" and get past the limit.
  const claimed = await db.otpCode.updateMany({
    where: { id: row.id, consumedAt: null, attempts: { lt: row.maxAttempts } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return { ok: false, reason: "locked" };
  const attempts = (await db.otpCode.findUnique({ where: { id: row.id }, select: { attempts: true } }))?.attempts ?? row.maxAttempts;

  const match = /^\d{6}$/.test(code) && codesMatch(row.codeHash, hashCode(phone, code));
  if (!match) {
    return attempts >= row.maxAttempts ? { ok: false, reason: "locked" } : { ok: false, reason: "wrong", triesLeft: row.maxAttempts - attempts };
  }
  // A code signs in once: only the request that marks it used wins.
  const used = await db.otpCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (used.count === 0) return { ok: false, reason: "expired" };
  return { ok: true };
}
