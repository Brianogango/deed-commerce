"use server";

import { localize } from "@/lib/i18n/messages";

import { redirect } from "next/navigation";

import { applyToBeAgent, type ApplyErrors, notifyApplicationStatus, payoutToken } from "@/lib/agent-apply";
import { requestCode, verifyCode } from "@/lib/auth/otp";
import { requestMeta } from "@/lib/auth/request";
import { getSession, requirePhoneSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { mockAdvanceApplication } from "@/lib/erp/agent-applications";
import { normaliseKenyanPhone } from "@/lib/phone";

export interface ApplyState {
  errors: ApplyErrors;
}

/** Sends a code to a payout number that isn't the applicant's own sign-in number (§9). */
async function sendPayoutCodeInner(rawPhone: string): Promise<{ sent?: boolean; verified?: boolean; token?: string; error?: string }> {
  const session = await getSession();
  if (!session) return { error: "Sign in again to continue." };
  const phone = normaliseKenyanPhone(String(rawPhone));
  if (!phone) return { error: "Enter the M-Pesa number for payouts, like 0712 345 678." };
  // Their own sign-in number was already proved at sign-in.
  if (phone === session.customer.phone) return { verified: true, token: payoutToken(session.customerId, phone) };
  const r = await requestCode(phone, (await requestMeta()).ip, "PAYOUT_NUMBER");
  if (!r.ok) return { error: `Too many codes for this number. Try again in ${Math.max(1, Math.ceil((r.retryAt - Date.now()) / 60_000))} minutes.` };
  return { sent: true };
}
export async function sendPayoutCodeAction(...args: Parameters<typeof sendPayoutCodeInner>) {
  return localize(await sendPayoutCodeInner(...args));
}

async function verifyPayoutCodeInner(rawPhone: string, code: string): Promise<{ token?: string; error?: string }> {
  const session = await getSession();
  if (!session) return { error: "Sign in again to continue." };
  const phone = normaliseKenyanPhone(String(rawPhone));
  if (!phone) return { error: "Enter the M-Pesa number for payouts, like 0712 345 678." };
  const r = await verifyCode(phone, String(code).replace(/\D/g, "").slice(0, 6), "PAYOUT_NUMBER");
  if (!r.ok) return { error: r.reason === "wrong" ? `That code isn't right. ${r.triesLeft} ${r.triesLeft === 1 ? "try" : "tries"} left.` : r.reason === "locked" ? "Too many wrong tries. Ask for a new code." : "That code has expired. Ask for a new one." };
  return { token: payoutToken(session.customerId, phone) };
}
export async function verifyPayoutCodeAction(...args: Parameters<typeof verifyPayoutCodeInner>) {
  return localize(await verifyPayoutCodeInner(...args));
}

async function submitInner(_prev: ApplyState, form: FormData): Promise<ApplyState> {
  const session = await requirePhoneSession("/xpress/apply");
  const s = (k: string, max = 200) => String(form.get(k) ?? "").slice(0, max);
  const r = await applyToBeAgent(session.customer, {
    shopName: s("shopName"),
    location: s("location"),
    lat: s("lat", 20),
    lng: s("lng", 20),
    hours: s("hours"),
    shopType: s("shopType", 20),
    shopPhoto: s("shopPhoto", 40),
    ownerName: s("ownerName"),
    idNumber: s("idNumber", 20),
    kraPinNumber: s("kraPinNumber", 20),
    email: s("email"),
    idFront: s("idFront", 40),
    idBack: s("idBack", 40),
    kraPin: s("kraPin", 40),
    permit: s("permit", 40),
    payoutPhone: s("payoutPhone", 30),
    payoutToken: s("payoutToken", 120),
    accept: form.get("accept") === "on",
  });
  if (!r.ok) return { errors: r.errors };
  redirect("/xpress/apply?sent=1");
}
export async function submitApplicationAction(...args: Parameters<typeof submitInner>) {
  return localize(await submitInner(...args));
}

/** Test sites only: play the Xpress manager reviewing the application in the ERP (A6.4). */
export async function mockAdvanceApplicationAction(): Promise<void> {
  const session = await requirePhoneSession("/xpress/apply");
  const ref = await db.agentApplication.findFirst({ where: { customerId: session.customerId }, orderBy: { createdAt: "desc" } });
  const next = ref ? mockAdvanceApplication(ref.erpApplicationId) : null;
  // As the ERP's agent_application.status_changed event would.
  if (ref && next) await notifyApplicationStatus(ref.erpApplicationId, next.state);
  redirect("/xpress/apply");
}
