import "server-only";

import { db } from "../db";
import { sendEmail } from "../email";
import { CODE_TTL_MS, IP_LIMIT, MAX_ATTEMPTS, PHONE_LIMIT, RESEND_AFTER_MS, type RequestCodeResult, type VerifyResult } from "./otp";
import { codesMatch, hashCode, newCode } from "./tokens";

/** Codes by email: the same rules as SMS codes (10 minutes, 5 tries, 3 per 15 minutes per address, 10 an hour per IP). */
export type EmailPurpose = "SIGN_IN" | "VERIFY" | "REAUTH" | "BUSINESS_PASSWORD_RESET" | "BUSINESS_EMAIL_CHANGE";

const SUBJECT: Record<EmailPurpose, string> = {
  SIGN_IN: "Your Deed sign-in code",
  VERIFY: "Confirm your email for Deed",
  REAUTH: "Your Deed security code",
  BUSINESS_PASSWORD_RESET: "Reset your Deed Business password",
  BUSINESS_EMAIL_CHANGE: "Confirm your new email for Deed Business",
};

const BODY: Record<EmailPurpose, (code: string) => string> = {
  SIGN_IN: (c) => `${c} is your Deed sign-in code. It expires in 10 minutes.\n\nIf you didn't try to sign in, you can ignore this email. Deed staff will never ask for this code.`,
  VERIFY: (c) => `${c} confirms this email address for your Deed account. It expires in 10 minutes.\n\nOnce confirmed, you can sign in with this email if you ever lose your phone number, and we'll send security alerts here.`,
  REAUTH: (c) => `${c} is your Deed security code. It expires in 10 minutes.\n\nSomeone is changing a security setting on your Deed account. If it isn't you, don't share this code with anyone.`,
  BUSINESS_PASSWORD_RESET: (c) => `${c} resets your Deed Business password. It expires in 10 minutes.\n\nIf you didn't ask for this, ignore this email. Deed staff will never ask for this code.`,
  BUSINESS_EMAIL_CHANGE: (c) => `${c} confirms this email for your Deed Business sign-in. It expires in 10 minutes.`,
};

export async function requestEmailCode(email: string, ip: string | null, purpose: EmailPurpose): Promise<RequestCodeResult> {
  const now = Date.now();
  const [recent, byIp] = await Promise.all([
    db.emailCode.findMany({ where: { email, createdAt: { gte: new Date(now - PHONE_LIMIT.windowMs) } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    ip ? db.emailCode.count({ where: { ip, createdAt: { gte: new Date(now - IP_LIMIT.windowMs) } } }) : Promise.resolve(0),
  ]);
  if (recent.length >= PHONE_LIMIT.count) return { ok: false, reason: "rate_limited", retryAt: recent[0]!.createdAt.getTime() + PHONE_LIMIT.windowMs };
  if (byIp >= IP_LIMIT.count) return { ok: false, reason: "rate_limited", retryAt: now + IP_LIMIT.windowMs };

  const code = newCode();
  await db.emailCode.updateMany({ where: { email, consumedAt: null }, data: { consumedAt: new Date(now) } });
  await db.emailCode.create({ data: { email, codeHash: hashCode(`email:${email}`, code), purpose, expiresAt: new Date(now + CODE_TTL_MS), ip, maxAttempts: MAX_ATTEMPTS } });
  await sendEmail({ to: email, subject: SUBJECT[purpose], text: BODY[purpose](code) }, { code });
  return { ok: true, resendAt: now + RESEND_AFTER_MS };
}

/** Checks the latest code sent to this address for this purpose. */
export async function verifyEmailCode(email: string, code: string, purpose: EmailPurpose): Promise<VerifyResult> {
  const row = await db.emailCode.findFirst({ where: { email, consumedAt: null, purpose }, orderBy: { createdAt: "desc" } });
  if (!row || row.expiresAt.getTime() < Date.now()) return { ok: false, reason: "expired" };
  if (row.attempts >= row.maxAttempts) return { ok: false, reason: "locked" };

  // Claim one try before comparing, in a single conditional update. Reading the count and writing
  // count + 1 afterwards let a burst of parallel guesses all see "0 tries used" and get past the limit.
  const claimed = await db.emailCode.updateMany({
    where: { id: row.id, consumedAt: null, attempts: { lt: row.maxAttempts } },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return { ok: false, reason: "locked" };
  const attempts = (await db.emailCode.findUnique({ where: { id: row.id }, select: { attempts: true } }))?.attempts ?? row.maxAttempts;

  const match = /^\d{6}$/.test(code) && codesMatch(row.codeHash, hashCode(`email:${email}`, code));
  if (!match) {
    return attempts >= row.maxAttempts ? { ok: false, reason: "locked" } : { ok: false, reason: "wrong", triesLeft: row.maxAttempts - attempts };
  }
  // A code signs in once: only the request that marks it used wins.
  const used = await db.emailCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (used.count === 0) return { ok: false, reason: "expired" };
  return { ok: true };
}

/** The words for a failed code, the same for SMS and email. */
export function codeProblem(r: Exclude<VerifyResult, { ok: true }>): string {
  if (r.reason === "locked") return "Too many wrong tries. Ask for a new code.";
  if (r.reason === "expired") return "That code has expired. Ask for a new one.";
  return `That code isn't right. ${r.triesLeft} ${r.triesLeft === 1 ? "try" : "tries"} left.`;
}
