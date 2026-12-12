"use server";

import type { AuthenticationResponseJSON, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { SignInState } from "@/app/[lang]/sign-in/actions";
import { codeProblem, requestEmailCode, verifyEmailCode } from "@/lib/auth/email-codes";
import { requestCode, verifyCode } from "@/lib/auth/otp";
import { finishRegistration, reauthOptions, registrationOptions, verifyPasskey } from "@/lib/auth/passkeys";
import { requestMeta, safeNext } from "@/lib/auth/request";
import { alertFactorAdded, changePhone, factorsOf, isEmptyAccount, joinPhoneAccount, lockFromLink, markVerified, recentlyVerified } from "@/lib/auth/security";
import { getSession, startSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { normaliseEmail } from "@/lib/email";
import { actionLang, localize, translateMessage } from "@/lib/i18n/messages";
import { normaliseKenyanPhone } from "@/lib/phone";

/**
 * Sign-in and security: proving it's you, passkeys, a confirmed email and a
 * new phone number. Every change here needs proof within the last 10 minutes
 * (lib/auth/security.ts says which proofs count).
 */

const NEW_PHONE = "deed_new_phone";
const NEW_EMAIL = "deed_new_email";
const HOME = "/account/security";
const cookieOpts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 15 * 60 };

const minutesUntil = (t: number) => Math.max(1, Math.ceil((t - Date.now()) / 60_000));

/** Signed in and past the recycled-number check. */
async function ownSession(next = HOME) {
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  if (!session.fullAccess) redirect(`/account/verify?next=${encodeURIComponent(next)}`);
  return session;
}

/** …and proved it's them in the last 10 minutes. */
async function verifiedSession(next: string) {
  const session = await ownSession(next);
  if (!recentlyVerified(session)) redirect(`${HOME}/confirm?next=${encodeURIComponent(next)}`);
  return session;
}

// ------------------------------------------------------------ proving it's you

/** A code to the current number. Only for accounts with no passkey and no confirmed email. */
export async function sendReauthSms(form: FormData): Promise<void> {
  const next = safeNext(form.get("next"), HOME);
  const session = await ownSession(next);
  const f = await factorsOf(session.customer);
  if (!f.smsAllowed || !session.customer.phone) redirect(`${HOME}/confirm?next=${encodeURIComponent(next)}`);
  const r = await requestCode(session.customer.phone, (await requestMeta()).ip, "REAUTH");
  redirect(`${HOME}/confirm?next=${encodeURIComponent(next)}&sent=sms${r.ok ? "" : "&limited=1"}`);
}

export async function sendReauthEmail(form: FormData): Promise<void> {
  const next = safeNext(form.get("next"), HOME);
  const session = await ownSession(next);
  const f = await factorsOf(session.customer);
  if (!f.email) redirect(`${HOME}/confirm?next=${encodeURIComponent(next)}`);
  const r = await requestEmailCode(f.email, (await requestMeta()).ip, "REAUTH");
  redirect(`${HOME}/confirm?next=${encodeURIComponent(next)}&sent=email${r.ok ? "" : "&limited=1"}`);
}

async function checkReauthInner(_prev: SignInState, form: FormData): Promise<SignInState> {
  const next = safeNext(form.get("next"), HOME);
  const via = form.get("via") === "email" ? "email" : "sms";
  const session = await ownSession(next);
  const f = await factorsOf(session.customer);
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  let r;
  if (via === "email") {
    if (!f.email) return { error: "Ask for a new code." };
    r = await verifyEmailCode(f.email, code, "REAUTH");
  } else {
    if (!f.smsAllowed || !session.customer.phone) return { error: "Use your passkey or your email to confirm." };
    r = await verifyCode(session.customer.phone, code, "REAUTH");
  }
  if (!r.ok) return { error: codeProblem(r) };
  await markVerified(session.id);
  redirect(next);
}

export async function checkReauth(...args: Parameters<typeof checkReauthInner>) {
  return localize(await checkReauthInner(...args));
}

export async function passkeyReauthOptions(): Promise<PublicKeyCredentialRequestOptionsJSON | null> {
  const session = await ownSession();
  return reauthOptions(session.customerId);
}

export async function passkeyReauth(response: AuthenticationResponseJSON, rawNext: string): Promise<{ ok: true; to: string } | { ok: false; error: string }> {
  const next = safeNext(rawNext, HOME);
  const session = await ownSession(next);
  const r = await verifyPasskey(response, "reauth", session.customerId);
  if (!r.ok) return { ok: false, error: translateMessage(r.error, await actionLang())! };
  await markVerified(session.id);
  return { ok: true, to: next };
}

// ------------------------------------------------------------ passkeys

export async function addPasskeyOptions(): Promise<PublicKeyCredentialCreationOptionsJSON | { error: string }> {
  const session = await getSession();
  if (!session?.fullAccess) return { error: translateMessage("Sign in again first.", await actionLang())! };
  // A first passkey may be added right after an SMS sign-in; replacing or adding more needs fresh proof.
  const f = await factorsOf(session.customer);
  if (!recentlyVerified(session) && (f.passkeys || f.email)) return { error: "confirm" };
  return registrationOptions(session.customer);
}

export async function addPasskey(response: RegistrationResponseJSON): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getSession();
  if (!session?.fullAccess) return { ok: false, error: translateMessage("Sign in again first.", await actionLang())! };
  const { userAgent } = await requestMeta();
  const r = await finishRegistration(session.customerId, response, userAgent);
  if (!r.ok) return { ok: false, error: translateMessage(r.error, await actionLang())! };
  const key = await db.passkey.findFirst({ where: { customerId: session.customerId }, orderBy: { createdAt: "desc" }, select: { label: true } });
  await alertFactorAdded(session.customer, "passkey_added", key?.label ?? "a new device");
  revalidatePath(HOME);
  return { ok: true };
}

export async function removePasskey(form: FormData): Promise<void> {
  const session = await verifiedSession(HOME);
  await db.passkey.deleteMany({ where: { id: String(form.get("id") ?? ""), customerId: session.customerId } });
  revalidatePath(HOME);
}

// ------------------------------------------------------------ email

async function startEmailInner(_prev: SignInState, form: FormData): Promise<SignInState> {
  const session = await verifiedSession(`${HOME}/email`);
  const email = normaliseEmail(form.get("email"));
  if (!email) return { error: "That email address doesn't look right.", phone: String(form.get("email") ?? "") };
  const c = session.customer;
  if (c.emailVerifiedAt && c.email === email) return { error: "That email is already confirmed on your account.", phone: email };
  if (await db.customer.findFirst({ where: { email, emailVerifiedAt: { not: null }, id: { not: c.id } }, select: { id: true } })) {
    return { error: "That email is confirmed on another Deed account. Use a different one.", phone: email };
  }
  const r = await requestEmailCode(email, (await requestMeta()).ip, "VERIFY");
  if (!r.ok) return { error: `Too many codes for this email. Try again in ${minutesUntil(r.retryAt)} minutes.`, phone: email };
  (await cookies()).set(NEW_EMAIL, email, cookieOpts);
  redirect(`${HOME}/email?step=code`);
}

export async function startEmail(...args: Parameters<typeof startEmailInner>) {
  return localize(await startEmailInner(...args));
}

async function confirmEmailInner(_prev: SignInState, form: FormData): Promise<SignInState> {
  const session = await verifiedSession(`${HOME}/email`);
  const jar = await cookies();
  const email = jar.get(NEW_EMAIL)?.value;
  if (!email) redirect(`${HOME}/email`);
  const r = await verifyEmailCode(email, String(form.get("code") ?? "").replace(/\D/g, ""), "VERIFY");
  if (!r.ok) return { error: codeProblem(r) };
  const before = session.customer;
  const oldEmail = before.emailVerifiedAt ? before.email : null;
  await db.customer.update({ where: { id: before.id }, data: { email, emailVerifiedAt: new Date() } });
  jar.delete(NEW_EMAIL);
  await alertFactorAdded(before, "email_changed", email, oldEmail);
  redirect(`${HOME}?done=email`);
}

export async function confirmEmail(...args: Parameters<typeof confirmEmailInner>) {
  return localize(await confirmEmailInner(...args));
}

// ------------------------------------------------------------ a new phone number

async function sendNewPhoneInner(_prev: SignInState, form: FormData): Promise<SignInState> {
  const session = await verifiedSession(`${HOME}/phone`);
  const raw = String(form.get("phone") ?? "");
  const phone = normaliseKenyanPhone(raw);
  if (!phone) return { error: "Enter a Kenyan mobile number, like 0712 345 678.", phone: raw };
  if (phone === session.customer.phone) return { error: "That's already the number on your account.", phone: raw };
  const r = await requestCode(phone, (await requestMeta()).ip, "PHONE_CHANGE");
  if (!r.ok) return { error: `Too many codes for this number. Try again in ${minutesUntil(r.retryAt)} minutes.`, phone: raw };
  (await cookies()).set(NEW_PHONE, phone, cookieOpts);
  const next = safeNext(form.get("next"), HOME);
  redirect(`${HOME}/phone?step=code${next === HOME ? "" : `&next=${encodeURIComponent(next)}`}`);
}

export async function sendNewPhone(...args: Parameters<typeof sendNewPhoneInner>) {
  return localize(await sendNewPhoneInner(...args));
}

async function confirmNewPhoneInner(_prev: SignInState, form: FormData): Promise<SignInState> {
  const session = await verifiedSession(`${HOME}/phone`);
  const jar = await cookies();
  const phone = jar.get(NEW_PHONE)?.value;
  if (!phone) redirect(`${HOME}/phone`);
  const r = await verifyCode(phone, String(form.get("code") ?? "").replace(/\D/g, ""), "PHONE_CHANGE");
  if (!r.ok) return { error: codeProblem(r) };
  const next = safeNext(form.get("next"), HOME);
  // The number already has an account (an earlier phone sign-up). The code proved it's theirs, so only
  // now is that said: an empty email or Google account joins it, and they carry on signed in to it.
  const owner = await db.customer.findUnique({ where: { phone }, select: { id: true } });
  if (owner && owner.id !== session.customerId && !(await isEmptyAccount(owner.id))) {
    const joined = await joinPhoneAccount(session.customerId, phone);
    if (!joined.ok) return { error: joined.error, signInWithPhone: true };
    jar.delete(NEW_PHONE);
    await startSession(joined.customerId, true, await requestMeta(), session.method === "google" ? "google" : "email");
    redirect(next === HOME ? `${HOME}?done=joined` : next);
  }
  const adding = !session.customer.phone;
  const changed = await changePhone({ customerId: session.customerId, newPhone: phone, by: "self", keepSessionId: session.id });
  if (!changed.ok) return { error: changed.error };
  jar.delete(NEW_PHONE);
  redirect(next === HOME ? `${HOME}?done=${adding ? "added" : "phone"}` : next);
}

export async function confirmNewPhone(...args: Parameters<typeof confirmNewPhoneInner>) {
  return localize(await confirmNewPhoneInner(...args));
}

// ------------------------------------------------------------ "Not you?"

export async function lockAccountFromLink(form: FormData): Promise<void> {
  const token = String(form.get("token") ?? "");
  const ok = await lockFromLink(token);
  redirect(ok ? `/lock/${encodeURIComponent(token)}?locked=1` : `/lock/${encodeURIComponent(token)}`);
}
