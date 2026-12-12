"use server";

import { actionLang, translateMessage } from "@/lib/i18n/messages";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { AuthenticationResponseJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/server";

import { accountForVerifiedEmail, finishStrongSignIn } from "@/lib/auth/accounts";
import { codeProblem, requestEmailCode, verifyEmailCode } from "@/lib/auth/email-codes";
import { requestCode, verifyCode } from "@/lib/auth/otp";
import { signInOptions, verifyPasskey } from "@/lib/auth/passkeys";
import { normaliseEmail } from "@/lib/email";
import { requestMeta, safeNext } from "@/lib/auth/request";
import { endSession, getSession, RECYCLED_AFTER_MS, startSession } from "@/lib/auth/session";
import { mergeGuestCart } from "@/lib/cart";
import { syncErpContactLater } from "@/lib/erp-contact";
import { db } from "@/lib/db";
import { normaliseKenyanPhone } from "@/lib/phone";

const PENDING_PHONE = "deed_signin_phone";
const PENDING_EMAIL = "deed_signin_email";
const LOCKED = "This account is locked for your safety. Sign in with your passkey or your confirmed email, or visit a Deed shop with your ID.";

export interface SignInState {
  error?: string;
  phone?: string;
  /** The number has its own account: offer to sign out and sign in with it. */
  signInWithPhone?: boolean;
}

function minutesUntil(t: number) {
  return Math.max(1, Math.ceil((t - Date.now()) / 60_000));
}

export async function sendCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const raw = String(form.get("phone") ?? "");
  const next = safeNext(form.get("next"));
  const phone = normaliseKenyanPhone(raw);
  if (!phone) return { error: translateMessage("Enter a Kenyan mobile number, like 0712 345 678.", await actionLang()), phone: raw };
  const { ip } = await requestMeta();
  const r = await requestCode(phone, ip);
  if (!r.ok) return { error: translateMessage(`Too many codes for this number. Try again in ${minutesUntil(r.retryAt)} minutes.`, await actionLang()), phone: raw };
  (await cookies()).set(PENDING_PHONE, phone, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 15 * 60 });
  redirect(`/sign-in/code?next=${encodeURIComponent(next)}`);
}

export async function resendCode(form: FormData): Promise<void> {
  const next = safeNext(form.get("next"));
  const phone = (await cookies()).get(PENDING_PHONE)?.value;
  if (!phone) redirect(`/sign-in/phone?next=${encodeURIComponent(next)}`);
  const { ip } = await requestMeta();
  const r = await requestCode(phone, ip);
  redirect(`/sign-in/code?next=${encodeURIComponent(next)}${r.ok ? "&resent=1" : "&limited=1"}`);
}

export async function checkCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const next = safeNext(form.get("next"));
  const jar = await cookies();
  const phone = jar.get(PENDING_PHONE)?.value;
  if (!phone) redirect(`/sign-in/phone?next=${encodeURIComponent(next)}`);
  const code = String(form.get("code") ?? "").replace(/\D/g, "");

  const r = await verifyCode(phone, code);
  if (!r.ok) {
    if (r.reason === "locked") return { error: translateMessage("Too many wrong tries. Ask for a new code.", await actionLang()) };
    if (r.reason === "expired") return { error: translateMessage("That code has expired. Ask for a new one.", await actionLang()) };
    return { error: translateMessage(`That code isn't right. ${r.triesLeft} ${r.triesLeft === 1 ? "try" : "tries"} left.`, await actionLang()) };
  }

  // Signing up creates a store account only; the ERP contact is created or matched at first purchase (§9).
  const existing = await db.customer.findUnique({ where: { phone } });
  // "Not you?" was tapped on an alert: an SMS code alone can't open this account until the owner proves it's them.
  if (existing?.lockedAt) return { error: translateMessage(LOCKED, await actionLang()) };
  const now = Date.now();
  const longGap = Boolean(existing?.lastActiveAt && now - existing.lastActiveAt.getTime() >= RECYCLED_AFTER_MS);
  const customer = existing
    ? await db.customer.update({ where: { id: existing.id }, data: { lastActiveAt: new Date(now) } })
    : await db.customer.create({ data: { phone, lastActiveAt: new Date(now) } });

  await startSession(customer.id, !longGap, await requestMeta());
  await mergeGuestCart(customer.id);
  jar.delete(PENDING_PHONE);

  if (customer.firstName && !customer.erpContactId) syncErpContactLater(customer.id);
  if (longGap) redirect(`/account/verify?next=${encodeURIComponent(next)}`);
  if (!customer.firstName) redirect(`/sign-in/welcome?next=${encodeURIComponent(next)}`);
  redirect(next);
}


/** Passkey sign-in, step 1: a challenge for the phone or computer to sign. */
export async function passkeyOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  return signInOptions();
}

/** Step 2: the signed answer. Returns where to go, or what went wrong. */
export async function passkeySignIn(response: AuthenticationResponseJSON, rawNext: string): Promise<{ ok: true; to: string } | { ok: false; error: string }> {
  const next = safeNext(rawNext);
  const r = await verifyPasskey(response, "sign_in");
  if (!r.ok) return { ok: false, error: translateMessage(r.error, await actionLang()) ?? r.error };
  return { ok: true, to: await finishStrongSignIn(r.customerId, "passkey", next) };
}

/**
 * Email sign-in or sign-up, step 1: a code to the address. A confirmed email opens its account;
 * a new one opens a new account once the code is entered (no phone needed). The answer is the
 * same either way, so addresses can't be tested.
 */
export async function sendEmailCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const next = safeNext(form.get("next"));
  const email = normaliseEmail(form.get("email"));
  if (!email) return { error: translateMessage("That email address doesn't look right.", await actionLang()), phone: String(form.get("email") ?? "") };
  const { ip } = await requestMeta();
  const r = await requestEmailCode(email, ip, "SIGN_IN");
  if (!r.ok) return { error: translateMessage(`Too many codes for this email. Try again in ${minutesUntil(r.retryAt)} minutes.`, await actionLang()), phone: email };
  (await cookies()).set(PENDING_EMAIL, email, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 15 * 60 });
  redirect(`/sign-in/email/code?next=${encodeURIComponent(next)}`);
}

export async function checkEmailCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const next = safeNext(form.get("next"));
  const jar = await cookies();
  const email = jar.get(PENDING_EMAIL)?.value;
  if (!email) redirect(`/sign-in/email?next=${encodeURIComponent(next)}`);
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  const r = await verifyEmailCode(email, code, "SIGN_IN");
  if (!r.ok) return { error: translateMessage(codeProblem(r), await actionLang()) };
  jar.delete(PENDING_EMAIL);
  const account = await accountForVerifiedEmail(email);
  redirect(await finishStrongSignIn(account.id, "email", next));
}

export interface WelcomeState {
  error?: string;
}

export async function saveWelcome(_prev: WelcomeState, form: FormData): Promise<WelcomeState> {
  const session = await getSession();
  const next = safeNext(form.get("next"));
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const email = String(form.get("email") ?? "").trim().slice(0, 200);
  if (name.length < 2) return { error: translateMessage("Tell us your name, as it should appear on receipts.", await actionLang()) };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: translateMessage("That email address doesn't look right.", await actionLang()) };
  const [firstName, ...rest] = name.split(" ");
  const current = session.customer;
  const lower = email.toLowerCase();
  // A confirmed email signs in and gets security alerts, so it only changes through Sign-in and security.
  if (current.emailVerifiedAt && current.email && lower !== current.email) {
    return { error: translateMessage("Your email is confirmed and used to sign in. Change it under Sign-in and security.", await actionLang()) };
  }
  await db.customer.update({ where: { id: session.customerId }, data: { firstName, lastName: rest.join(" ") || null, email: lower || null } });
  // The name is known now: into the ERP's Contacts (matched by phone or email, never doubled).
  syncErpContactLater(session.customerId);
  redirect(next);
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect("/");
}

/** Test sites without Google keys: the stand-in picker signs in as the Google account typed. */
export async function googleStandInSignIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const { googleStandIn } = await import("@/lib/auth/google");
  const next = safeNext(form.get("next"));
  if (!googleStandIn()) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const email = normaliseEmail(form.get("email"));
  if (!email) return { error: translateMessage("That email address doesn't look right.", await actionLang()), phone: String(form.get("email") ?? "") };
  const local = email.split("@")[0]!.replace(/[^a-z]+/gi, " ").trim();
  const firstName = local ? local[0]!.toUpperCase() + local.slice(1).split(" ")[0]! : null;
  const account = await accountForVerifiedEmail(email, { googleSub: `standin:${email}`, firstName });
  redirect(await finishStrongSignIn(account.id, "google", next));
}

/** "Sign in with that number instead": out of this account, on to the SMS sign-in. */
export async function switchToPhoneSignIn(): Promise<void> {
  await endSession();
  redirect("/sign-in/phone?next=/account");
}
