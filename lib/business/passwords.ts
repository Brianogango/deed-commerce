import "server-only";

import { codeProblem, requestEmailCode, verifyEmailCode } from "../auth/email-codes";
import { requestCode, verifyCode } from "../auth/otp";
import { hashToken, newToken } from "../auth/tokens";
import { db } from "../db";
import { sendEmailQuietly } from "../email";
import { absoluteUrl } from "../site";
import { hashPassword, passwordProblem } from "./crypto";

/**
 * Forgotten passwords (§9). A code goes to the work email, and by SMS too when
 * a phone is on file; either code works. An administrator can also make a link.
 * A reset never skips the authenticator: approvers, finance and administrators
 * still enter their code after signing in.
 */

const LINK_TTL_MS = 24 * 3_600_000;

/** Sends codes if the email belongs to an active user. Says nothing about whether it did. */
export async function requestPasswordReset(email: string, ip: string | null): Promise<void> {
  const user = await db.businessUser.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user?.active) return;
  await requestEmailCode(user.email, ip, "BUSINESS_PASSWORD_RESET");
  if (user.phone) await requestCode(user.phone, ip, "BUSINESS_PASSWORD_RESET");
}

async function setPassword(userId: string, password: string) {
  await db.businessUser.update({ where: { id: userId }, data: { passwordHash: hashPassword(password), failedLogins: 0, lockedUntil: null } });
  // Anyone signed in with the old password is signed out.
  await db.businessSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export type ResetResult = { ok: true; userId: string } | { ok: false; error: string };

export async function resetWithCode(email: string, code: string, password: string): Promise<ResetResult> {
  const user = await db.businessUser.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user?.active) return { ok: false, error: "That code didn't match. Send a new code." };
  const pw = passwordProblem(password);
  if (pw) return { ok: false, error: pw };
  const digits = code.replace(/\D/g, "").slice(0, 6);
  // The emailed code, or the texted one: whichever arrived.
  let check = await verifyEmailCode(user.email, digits, "BUSINESS_PASSWORD_RESET");
  if (!check.ok && user.phone) {
    const sms = await verifyCode(user.phone, digits, "BUSINESS_PASSWORD_RESET");
    if (sms.ok || check.reason === "expired") check = sms;
  }
  if (!check.ok) return { ok: false, error: codeProblem(check) };
  await setPassword(user.id, password);
  await sendEmailQuietly({ to: user.email, subject: "Your Deed Business password was reset", text: "Your Deed Business password was just reset and other devices were signed out.\n\nIf this wasn't you, tell your administrator right away." });
  return { ok: true, userId: user.id };
}

/** An administrator makes a one-time reset link for a colleague in the same organisation. */
export async function createResetLink(adminId: string, organisationId: string, userId: string): Promise<{ ok: true; url: string; name: string } | { ok: false; error: string }> {
  const user = await db.businessUser.findFirst({ where: { id: userId, organisationId, active: true } });
  if (!user) return { ok: false, error: "Unknown user." };
  if (user.id === adminId) return { ok: false, error: "Change your own password from My profile." };
  await db.businessPasswordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
  const token = newToken();
  await db.businessPasswordReset.create({ data: { userId, tokenHash: hashToken(token), createdById: adminId, expiresAt: new Date(Date.now() + LINK_TTL_MS) } });
  return { ok: true, url: absoluteUrl(`/b/reset/${token}`), name: user.name };
}

export async function resetLinkUser(token: string) {
  const r = await db.businessPasswordReset.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!r || r.usedAt || r.expiresAt.getTime() < Date.now() || !r.user.active) return null;
  return r;
}

export async function resetWithLink(token: string, password: string): Promise<ResetResult> {
  const r = await resetLinkUser(token);
  if (!r) return { ok: false, error: "This reset link has expired or was already used. Ask your administrator for a new one." };
  const pw = passwordProblem(password);
  if (pw) return { ok: false, error: pw };
  // Claim the link in one step: of two submissions at the same moment only one finds it unused.
  const claimed = await db.businessPasswordReset.updateMany({ where: { id: r.id, usedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) return { ok: false, error: "This reset link has expired or was already used. Ask your administrator for a new one." };
  await setPassword(r.userId, password);
  return { ok: true, userId: r.userId };
}
