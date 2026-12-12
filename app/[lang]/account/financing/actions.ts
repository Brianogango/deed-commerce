"use server";

import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { mockSetPaymentOutcome } from "@/lib/erp/commerce";
import { mockDecide, mockSettle } from "@/lib/erp/financing";
import { payDeposit } from "@/lib/financing";
import { actionLang, translateMessage } from "@/lib/i18n/messages";
import { normaliseKenyanPhone } from "@/lib/phone";
import { revalidateStore } from "@/lib/revalidate";

export interface DepositState {
  error?: string;
  sent?: boolean;
}

/** "Pay deposit" (A3.8): an M-Pesa prompt for the deposit the partner set. */
export async function payDepositAction(applicationId: string, _prev: DepositState, form: FormData): Promise<DepositState> {
  const session = await getSession();
  const lang = await actionLang();
  if (!session) return { error: translateMessage("Sign in again to continue.", lang) };
  const phone = normaliseKenyanPhone(String(form.get("phone") ?? "")) ?? session.customer.phone;
  if (!phone) return { error: translateMessage("Enter the M-Pesa number that will pay, like 0712 345 678.", lang) };
  const r = await payDeposit(session.customerId, applicationId, phone);
  if (!r.ok) return { error: translateMessage(r.message, lang) };
  revalidateStore("/account/financing");
  return { sent: true };
}

async function ownApp(erpApplicationId: string) {
  const session = await getSession();
  if (!session || !isMockMode() || process.env.SITE_ENV === "production") return null;
  return db.financingApplication.findFirst({ where: { erpApplicationId, customerId: session.customerId }, include: { order: true } });
}

/** Test sites only: the sample partner's page decides, then returns to the store as the partner would. */
export async function mockDecideAction(erpApplicationId: string, approve: boolean): Promise<void> {
  const app = await ownApp(erpApplicationId);
  if (!app) redirect("/account/financing");
  mockDecide(erpApplicationId, approve);
  redirect(`/account/financing?order=${app.order.number}`);
}

/** Test sites only: play the customer's phone for the deposit prompt. */
export async function mockDepositAction(erpApplicationId: string): Promise<void> {
  const app = await ownApp(erpApplicationId);
  if (app?.depositPaymentRef) mockSetPaymentOutcome(app.depositPaymentRef, "booked");
  redirect(`/account/financing?order=${app?.order.number ?? ""}`);
}

/** Test sites only: the partner pays Deed. */
export async function mockSettleAction(erpApplicationId: string): Promise<void> {
  const app = await ownApp(erpApplicationId);
  if (app) mockSettle(erpApplicationId);
  redirect(`/account/financing?order=${app?.order.number ?? ""}`);
}
