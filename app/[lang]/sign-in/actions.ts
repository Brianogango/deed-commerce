"use server";

import { actionLang, translateMessage } from "@/lib/i18n/messages";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { requestCode, verifyCode } from "@/lib/auth/otp";
import { requestMeta, safeNext } from "@/lib/auth/request";
import { endSession, getSession, RECYCLED_AFTER_MS, startSession } from "@/lib/auth/session";
import { mergeGuestCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { normaliseKenyanPhone } from "@/lib/phone";

const PENDING_PHONE = "deed_signin_phone";

export interface SignInState {
  error?: string;
  phone?: string;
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
  if (!phone) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const { ip } = await requestMeta();
  const r = await requestCode(phone, ip);
  redirect(`/sign-in/code?next=${encodeURIComponent(next)}${r.ok ? "&resent=1" : "&limited=1"}`);
}

export async function checkCode(_prev: SignInState, form: FormData): Promise<SignInState> {
  const next = safeNext(form.get("next"));
  const jar = await cookies();
  const phone = jar.get(PENDING_PHONE)?.value;
  if (!phone) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const code = String(form.get("code") ?? "").replace(/\D/g, "");

  const r = await verifyCode(phone, code);
  if (!r.ok) {
    if (r.reason === "locked") return { error: translateMessage("Too many wrong tries. Ask for a new code.", await actionLang()) };
    if (r.reason === "expired") return { error: translateMessage("That code has expired. Ask for a new one.", await actionLang()) };
    return { error: translateMessage(`That code isn't right. ${r.triesLeft} ${r.triesLeft === 1 ? "try" : "tries"} left.`, await actionLang()) };
  }

  // Signing up creates a store account only; the ERP contact is created or matched at first purchase (§9).
  const existing = await db.customer.findUnique({ where: { phone } });
  const now = Date.now();
  const longGap = Boolean(existing?.lastActiveAt && now - existing.lastActiveAt.getTime() >= RECYCLED_AFTER_MS);
  const customer = existing
    ? await db.customer.update({ where: { id: existing.id }, data: { lastActiveAt: new Date(now) } })
    : await db.customer.create({ data: { phone, lastActiveAt: new Date(now) } });

  await startSession(customer.id, !longGap, await requestMeta());
  await mergeGuestCart(customer.id);
  jar.delete(PENDING_PHONE);

  if (longGap) redirect(`/account/verify?next=${encodeURIComponent(next)}`);
  if (!customer.firstName) redirect(`/sign-in/welcome?next=${encodeURIComponent(next)}`);
  redirect(next);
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
  await db.customer.update({ where: { id: session.customerId }, data: { firstName, lastName: rest.join(" ") || null, email: email || null } });
  redirect(next);
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect("/");
}
