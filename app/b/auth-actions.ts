"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { hashToken } from "@/lib/auth/tokens";
import { requestMeta, safeNext } from "@/lib/auth/request";
import { decryptSecret, encryptSecret, hashPassword, passwordProblem, verifyPassword, verifyTotp } from "@/lib/business/crypto";
import { requestPasswordReset, resetWithCode, resetWithLink } from "@/lib/business/passwords";
import { needsSecondFactor } from "@/lib/business/roles";
import { endBizSession, getBizSession, startBizSession } from "@/lib/business/session";
import { finishSignup, resendSignupCode, startSignup } from "@/lib/business/signup";
import { db } from "@/lib/db";
import { addCompanyContact, lookupCompany } from "@/lib/erp/business";
import { normaliseKenyanPhone } from "@/lib/phone";
import { PHONE_TAKEN, phoneTaken } from "@/lib/business/phone-owner";
import { BACKUP_COOKIE, issueBackupCodes, redeemBackupCode } from "@/lib/business/backup-codes";
import { sendEmailQuietly } from "@/lib/email";
import { allow, full, type Window } from "@/lib/rate-limit";

export interface FormState {
  error?: string;
  values?: Record<string, string>;
}

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
/**
 * Wrong passwords. One address gets 5 tries at an account and 30 overall before it waits, so
 * it can't sweep many accounts; the account itself locks only after 20 wrong passwords from
 * anywhere, so a stranger who knows a work email can't keep its owner locked out with 5.
 */
const PER_ADDRESS_ACCOUNT: Window[] = [{ ms: LOCK_MS, max: 5 }];
const PER_ADDRESS: Window[] = [{ ms: 60 * 60_000, max: 30 }];
const ACCOUNT_LOCK_FAILS = 20;
const LOCKED = "Too many wrong codes. This account is locked for 15 minutes. Sign in again after that.";

/**
 * A wrong authenticator or backup code counts like a wrong password: five in a row lock the
 * account for 15 minutes and end this half-signed-in session, so someone holding only the
 * password can't keep guessing 6-digit codes.
 */
async function secondFactorFailed(userId: string): Promise<void> {
  // Counted atomically, so parallel guesses each add one.
  const { failedLogins: fails } = await db.businessUser.update({ where: { id: userId }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
  if (fails < MAX_FAILS) return;
  await db.businessUser.update({ where: { id: userId }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } });
  await db.businessSession.updateMany({ where: { userId, revokedAt: null, mfaVerifiedAt: null }, data: { revokedAt: new Date() } });
  await endBizSession();
  redirect("/b/sign-in?locked=1");
}

const lockedNow = (u: { lockedUntil: Date | null }) => Boolean(u.lockedUntil && u.lockedUntil.getTime() > Date.now());
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const afterSignIn = (roles: string[], next: string) => (needsSecondFactor(roles) ? `/b/security/verify?next=${encodeURIComponent(next)}` : next);

const SIGNUP_COOKIE = "deed_biz_signup";
const RESET_COOKIE = "deed_biz_reset";
const cookieOpts = (minutes: number) => ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/b", maxAge: minutes * 60 });

export type LookupResult =
  | { state: "invalid" }
  | { state: "busy" }
  | { state: "on_portal"; name: string | null }
  | { state: "known"; name: string; registrationNumber: string | null; address: string | null }
  | { state: "new" };

// Lookups per IP in a 10-minute window: enough to fix a typo, not to walk the KRA PIN space.
const LOOKUP_LIMIT = 20;
const lookups = ((globalThis as unknown as { __deedBizLookups?: Map<string, number[]> }).__deedBizLookups ??= new Map<string, number[]>());

/**
 * Register, first step: is the company already a Deed client, or already on Deed Business?
 * Shows only what a tax invoice would: the name, registration number and address.
 */
export async function lookupCompanyAction(kraPinRaw: string): Promise<LookupResult> {
  const kraPin = String(kraPinRaw ?? "").trim().toUpperCase();
  if (!/^[AP]\d{9}[A-Z]$/.test(kraPin)) return { state: "invalid" };
  const ip = (await requestMeta()).ip ?? "unknown";
  const now = Date.now();
  const recent = (lookups.get(ip) ?? []).filter((t: number) => now - t < 10 * 60_000);
  if (recent.length >= LOOKUP_LIMIT) return { state: "busy" };
  lookups.set(ip, [...recent, now]);
  if (await db.organisation.findFirst({ where: { kraPin, status: { not: "declined" } }, select: { id: true } })) return { state: "on_portal", name: null };
  try {
    const r = await lookupCompany(kraPin);
    // Only Deed's own records here; Deed checks the PIN with KRA when it reviews the registration.
    if (!r.found) return { state: "new" };
    if (r.onPortal) return { state: "on_portal", name: r.name };
    return { state: "known", name: r.name, registrationNumber: r.registrationNumber, address: r.address };
  } catch {
    // ERP unreachable: carry on as a new company; registration matches it by KRA PIN anyway.
    return { state: "new" };
  }
}

/** Register an organisation, step 1 (A1.14): check the details and text a code to the applicant's phone. */
export async function registerOrganisation(_prev: FormState, form: FormData): Promise<FormState> {
  const v = {
    name: str(form, "name", 160),
    kraPin: str(form, "kraPin", 20).toUpperCase(),
    registrationNumber: str(form, "registrationNumber", 40),
    address: str(form, "address", 200),
    person: str(form, "person", 120),
    title: str(form, "title", 60) || "Managing Director",
    email: str(form, "email").toLowerCase(),
    phone: str(form, "phone", 30),
  };
  const r = await startSignup(v, String(form.get("password") ?? ""), (await requestMeta()).ip);
  if (!r.ok) return { error: r.error, values: v };
  (await cookies()).set(SIGNUP_COOKIE, r.token, cookieOpts(30));
  redirect("/b/register/verify");
}

/** Step 2: the code matched, so the organisation is created and its administrator signed in. */
export async function confirmRegistration(_prev: FormState, form: FormData): Promise<FormState> {
  const jar = await cookies();
  const r = await finishSignup(jar.get(SIGNUP_COOKIE)?.value, str(form, "code", 10));
  if (!r.ok) {
    if (r.restart) jar.delete({ name: SIGNUP_COOKIE, path: "/b" });
    return { error: r.error, values: r.restart ? { restart: "1" } : undefined };
  }
  jar.delete({ name: SIGNUP_COOKIE, path: "/b" });
  await startBizSession(r.userId);
  redirect("/b/security/setup?next=/b");
}

export async function resendRegistrationCode(): Promise<void> {
  const ok = await resendSignupCode((await cookies()).get(SIGNUP_COOKIE)?.value, (await requestMeta()).ip);
  redirect(ok ? "/b/register/verify?resent=1" : "/b/register/verify?limited=1");
}

/** Forgot password, step 1: text a code if the account has a phone. The answer is the same either way. */
export async function forgotPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter your work email.", values: { email } };
  await requestPasswordReset(email, (await requestMeta()).ip);
  (await cookies()).set(RESET_COOKIE, email, cookieOpts(15));
  redirect("/b/forgot/code");
}

/** Step 2: the code and a new password. Signs in; approvers still enter their authenticator code. */
export async function resetPasswordWithCode(_prev: FormState, form: FormData): Promise<FormState> {
  const jar = await cookies();
  const email = jar.get(RESET_COOKIE)?.value;
  if (!email) redirect("/b/forgot");
  const r = await resetWithCode(email, str(form, "code", 10), String(form.get("password") ?? ""));
  if (!r.ok) return { error: r.error };
  jar.delete({ name: RESET_COOKIE, path: "/b" });
  return signInAfterReset(r.userId);
}

/** A reset link from the administrator. */
export async function resetPasswordWithLink(_prev: FormState, form: FormData): Promise<FormState> {
  const r = await resetWithLink(str(form, "token", 100), String(form.get("password") ?? ""));
  if (!r.ok) return { error: r.error };
  return signInAfterReset(r.userId);
}

async function signInAfterReset(userId: string): Promise<never> {
  const user = await db.businessUser.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  await startBizSession(user.id);
  if (!needsSecondFactor(user.roles)) redirect("/b?reset=1");
  redirect(user.totpEnabledAt ? afterSignIn(user.roles, "/b?reset=1") : "/b/security/setup?next=/b");
}

export async function signInBusiness(_prev: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const next = safeNext(form.get("next"), "/b");
  const ip = (await requestMeta()).ip ?? "unknown";
  const addressKey = `biz-signin:${ip}`;
  const accountKey = `biz-signin:${ip}:${email}`;
  if (full(addressKey, PER_ADDRESS) || full(accountKey, PER_ADDRESS_ACCOUNT)) return { error: "Too many tries from this connection. Wait 15 minutes, or reset your password.", values: { email } };
  const user = await db.businessUser.findUnique({ where: { email } });
  const generic = { error: "That email and password don't match.", values: { email } };
  const failed = () => {
    allow(addressKey, PER_ADDRESS);
    allow(accountKey, PER_ADDRESS_ACCOUNT);
  };
  if (!user || !user.active) {
    hashPassword("timing-equaliser");
    failed();
    return generic;
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) return { error: "Too many tries. This account is locked for 15 minutes.", values: { email } };
  if (!verifyPassword(password, user.passwordHash)) {
    failed();
    // Count the failure atomically (parallel guesses each add one), then lock once the account-wide count is reached.
    const { failedLogins: fails } = await db.businessUser.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
    if (fails >= ACCOUNT_LOCK_FAILS) await db.businessUser.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } });
    return generic;
  }
  await db.businessUser.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await startBizSession(user.id);
  if (!needsSecondFactor(user.roles)) redirect(next);
  redirect(user.totpEnabledAt ? afterSignIn(user.roles, next) : `/b/security/setup?next=${encodeURIComponent(next)}`);
}

export async function confirmTotpSetup(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getBizSession();
  const next = safeNext(form.get("next"), "/b");
  if (!s) redirect("/b/sign-in");
  // Only a first set-up. Replacing an authenticator that is already on would let anyone with the
  // password skip it (this action is reachable directly, not only from the set-up page); a lost
  // phone goes through a backup code or an administrator's reset instead.
  if (s.user.totpEnabledAt) redirect(`/b/security/verify?next=${encodeURIComponent(next)}`);
  const secret = String(form.get("secret") ?? "");
  const code = str(form, "code", 6).replace(/\D/g, "");
  // The secret was shown to this user; entering a valid code proves their app holds it.
  if (!/^[A-Z2-7]{32}$/.test(secret) || !verifyTotp(secret, code)) {
    return { error: "That code didn't match. Check the time on your phone and enter the newest code.", values: { secret } };
  }
  await db.businessUser.update({ where: { id: s.user.id }, data: { totpSecretEnc: encryptSecret(secret), totpEnabledAt: new Date() } });
  await db.businessSession.update({ where: { id: s.id }, data: { mfaVerifiedAt: new Date() } });
  // Backup codes for the day the phone is lost, shown once on the next page.
  await showBackupCodes(s.user.id, await issueBackupCodes(s.user.id));
  redirect(`/b/security/backup-codes?next=${encodeURIComponent(next)}`);
}

async function showBackupCodes(userId: string, codes: string[]) {
  (await cookies()).set(BACKUP_COOKIE, encryptSecret(JSON.stringify({ u: userId, c: codes })), { ...cookieOpts(15), path: "/b/security" });
}

/** "I've saved them": the codes stop being shown. */
export async function finishBackupCodes(form: FormData): Promise<void> {
  (await cookies()).delete({ name: BACKUP_COOKIE, path: "/b/security" });
  redirect(safeNext(form.get("next"), "/b"));
}

/** My profile → new backup codes. Needs the password; the old codes stop working. */
export async function renewBackupCodes(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getBizSession();
  if (!s) redirect("/b/sign-in");
  if (!s.user.totpEnabledAt || !s.mfaVerifiedAt) return { error: "Turn on your authenticator app first." };
  if (!verifyPassword(String(form.get("password") ?? ""), s.user.passwordHash)) return { error: "That password doesn't match." };
  await showBackupCodes(s.user.id, await issueBackupCodes(s.user.id));
  await sendEmailQuietly({ to: s.user.email, subject: "New Deed Business backup codes", text: "You made new backup codes for your Deed Business authenticator. The old ones no longer work.\n\nIf this wasn't you, change your password and tell your administrator right away." });
  redirect("/b/security/backup-codes?next=/b/profile");
}

/** Lost or flat phone: one backup code instead of the 6-digit code. Each works once. */
export async function verifyBackupCode(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getBizSession();
  const next = safeNext(form.get("next"), "/b");
  if (!s) redirect("/b/sign-in");
  if (!s.user.totpEnabledAt) redirect(`/b/security/setup?next=${encodeURIComponent(next)}`);
  if (lockedNow(s.user)) return { error: LOCKED };
  const left = await redeemBackupCode(s.user.id, str(form, "backupCode", 30));
  if (left === null) {
    await secondFactorFailed(s.user.id);
    return { error: "That backup code didn't match, or it was already used." };
  }
  await db.businessUser.update({ where: { id: s.user.id }, data: { failedLogins: 0 } });
  await db.businessSession.update({ where: { id: s.id }, data: { mfaVerifiedAt: new Date() } });
  await sendEmailQuietly({
    to: s.user.email,
    subject: "A Deed Business backup code was used",
    text: `Someone signed in to your Deed Business account with a backup code. ${left} ${left === 1 ? "code is" : "codes are"} left.\n\nIf this wasn't you, change your password and tell your administrator right away. Make new codes from My profile.`,
  });
  redirect(left <= 2 ? "/b/profile?backup=low" : next);
}

export async function verifySecondFactor(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getBizSession();
  const next = safeNext(form.get("next"), "/b");
  if (!s) redirect("/b/sign-in");
  if (!s.user.totpSecretEnc) redirect(`/b/security/setup?next=${encodeURIComponent(next)}`);
  if (lockedNow(s.user)) return { error: LOCKED };
  const code = str(form, "code", 6).replace(/\D/g, "");
  let secret: string;
  try {
    secret = decryptSecret(s.user.totpSecretEnc);
  } catch (e) {
    // The saved authenticator can't be read (e.g. the server's BUSINESS_MFA_KEY changed since it was set
    // up), so no code will ever match. Say so instead of failing the page.
    console.error(`[business] authenticator secret unreadable for user ${s.user.id}: ${(e as Error).message}`);
    return { error: "Your authenticator can't be checked right now, so no code will work. Use a backup code below, or ask your company's administrator (or Deed) to reset your authenticator." };
  }
  if (!verifyTotp(secret, code)) {
    await secondFactorFailed(s.user.id);
    return { error: "That code didn't match. Enter the newest code for Deed Business from your authenticator app. If it still fails, check your phone's time is set automatically." };
  }
  await db.businessUser.update({ where: { id: s.user.id }, data: { failedLogins: 0 } });
  await db.businessSession.update({ where: { id: s.id }, data: { mfaVerifiedAt: new Date() } });
  redirect(next);
}

export async function acceptInvite(_prev: FormState, form: FormData): Promise<FormState> {
  const token = str(form, "token", 100);
  const name = str(form, "name", 120);
  const phone = normaliseKenyanPhone(str(form, "phone", 30));
  const password = String(form.get("password") ?? "");
  // Signed in as someone else on this browser: joining would quietly swap accounts, so they sign out first.
  const current = await getBizSession();
  if (current) return { error: `You're signed in as ${current.user.email}. Sign out first, then open the invite link again.` };
  const invite = await db.businessInvite.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!invite || invite.acceptedAt || invite.expiresAt.getTime() < Date.now()) return { error: "This invite has expired. Ask your administrator for a new one." };
  if (name.length < 2) return { error: "Enter your name." };
  if (!phone) return { error: "Enter your Kenyan mobile number. It's how you reset a forgotten password." };
  if (await phoneTaken(phone)) return { error: PHONE_TAKEN };
  const pw = passwordProblem(password);
  if (pw) return { error: pw };
  if (await db.businessUser.findUnique({ where: { email: invite.email } })) return { error: "That email already has an account. Sign in instead." };
  const user = await db.businessUser.create({
    data: { organisationId: invite.organisationId, email: invite.email, name, phone, roles: invite.roles, title: invite.title, department: invite.department, passwordHash: hashPassword(password) },
  });
  await db.businessInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
  // The ERP keeps them as a contact of the company, so staff know who's who. Not worth failing the join over.
  const org = await db.organisation.findUnique({ where: { id: invite.organisationId }, select: { erpCompanyId: true } });
  if (org?.erpCompanyId) {
    await addCompanyContact(org.erpCompanyId, { name, email: invite.email, phone, jobTitle: invite.title ?? undefined }).catch((e) => console.warn(`[business] contact not added in the ERP: ${(e as Error).message}`));
  }
  await startBizSession(user.id);
  redirect(needsSecondFactor(user.roles) ? "/b/security/setup?next=/b" : "/b");
}

/** On an invite page while signed in: sign out of that account and come back to the invite. */
export async function signOutForInvite(form: FormData): Promise<void> {
  const token = str(form, "token", 100).replace(/[^A-Za-z0-9_-]/g, "");
  await endBizSession();
  redirect(token ? `/b/invite/${token}` : "/b/sign-in");
}

export async function signOutBusiness(): Promise<void> {
  await endBizSession();
  redirect("/b/sign-in");
}
