"use server";

import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { mockAdvanceOrder, mockSetPaymentOutcome } from "@/lib/erp/commerce";
import { applyOrderEvent, type CheckoutErrors, placeOrder, resendPrompt } from "@/lib/orders";

export interface CheckoutState {
  errors: CheckoutErrors;
  newTotal?: number;
}

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function placeOrderAction(_prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/checkout");
  const fulfilment = str(form, "fulfilment") === "delivery" ? "delivery" : "collect";
  const r = await placeOrder(session.customerId, {
    fulfilment,
    locationId: str(form, "locationId") || undefined,
    address:
      fulfilment === "delivery"
        ? { recipient: str(form, "recipient", 120), phone: str(form, "addressPhone", 30), county: str(form, "county", 60), town: str(form, "town", 80), street: str(form, "street", 160), landmark: str(form, "landmark", 160) || undefined }
        : undefined,
    receipt: str(form, "receipt") === "business" ? "business" : "personal",
    kraPin: str(form, "kraPin", 20) || undefined,
    companyName: str(form, "companyName", 160) || undefined,
    email: str(form, "email") || undefined,
    mpesaPhone: str(form, "mpesaPhone", 30),
    expectedTotal: Number(form.get("expectedTotal")),
  });
  if (!r.ok) return { errors: r.errors, newTotal: r.newTotal };
  redirect(`/checkout/status/${r.orderNumber}`);
}

export async function resendPromptAction(number: string): Promise<{ ok: boolean; message?: string }> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Sign in again to continue." };
  return resendPrompt(session.customerId, number);
}

async function ownOrder(number: string) {
  const session = await getSession();
  if (!session) return null;
  return db.order.findFirst({ where: { number, customerId: session.customerId }, include: { payments: { orderBy: { createdAt: "desc" } } } });
}

/** Test sites only: play the customer's phone (enter PIN, cancel, or let it time out). */
export async function mockPaymentAction(number: string, outcome: "booked" | "cancelled" | "expired"): Promise<void> {
  const order = await ownOrder(number);
  const ref = order?.payments.find((p) => p.status === "PENDING")?.erpPaymentRef;
  if (ref) mockSetPaymentOutcome(ref, outcome);
}

/** Test sites only: move the order one step, as ERP events would. */
export async function mockAdvanceAction(number: string): Promise<void> {
  const order = await ownOrder(number);
  if (!order?.erpSaleOrderId) return;
  const event = mockAdvanceOrder(order.erpSaleOrderId);
  if (event) await applyOrderEvent(order.erpSaleOrderId, event);
}
