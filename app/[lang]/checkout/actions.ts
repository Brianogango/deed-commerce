"use server";


import { actionLang, translateErrors, translateMessage } from "@/lib/i18n/messages";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { mockAdvanceOrder, mockSetPaymentOutcome } from "@/lib/erp/commerce";
import { isMockMode } from "@/lib/erp/client";
import { applyOrderEvent, type CheckoutErrors, placeOrder, resendPrompt, retryCard } from "@/lib/orders";

export interface CheckoutState {
  errors: CheckoutErrors;
  newTotal?: number;
}

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function placeOrderAction(_prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/checkout");
  const fulfilment = str(form, "fulfilment") === "delivery" ? "delivery" : "collect";
  const someoneElse = fulfilment === "collect" && str(form, "collectorWho") === "other";
  const r = await placeOrder(session.customerId, {
    fulfilment,
    locationId: str(form, "locationId") || undefined,
    address:
      fulfilment === "delivery"
        ? {
            recipient: str(form, "recipient", 120),
            phone: str(form, "addressPhone", 30),
            county: str(form, "county", 60),
            town: str(form, "town", 80),
            street: str(form, "street", 160),
            building: str(form, "building", 160) || undefined,
            landmark: str(form, "landmark", 160) || undefined,
            instructions: str(form, "instructions", 300) || undefined,
          }
        : undefined,
    contactName: form.has("contactName") ? str(form, "contactName", 120) : undefined,
    collector: someoneElse ? { name: str(form, "collectorName", 120), phone: str(form, "collectorPhone", 30) } : undefined,
    receipt: str(form, "receipt") === "business" ? "business" : "personal",
    kraPin: str(form, "kraPin", 20) || undefined,
    companyName: str(form, "companyName", 160) || undefined,
    email: str(form, "email") || undefined,
    method: str(form, "method") === "card" ? "card" : str(form, "method") === "paylater" ? "paylater" : "mpesa",
    partnerId: str(form, "partnerId", 60) || undefined,
    mpesaPhone: str(form, "mpesaPhone", 30),
    expectedTotal: Number(form.get("expectedTotal")),
  });
  if (!r.ok) return { errors: translateErrors(r.errors, await actionLang()), newTotal: r.newTotal };
  // Card or pay later: on to the provider's or partner's own page (hosts checked by the ERP client).
  redirect(r.checkoutUrl ?? `/checkout/status/${r.orderNumber}`);
}

export async function resendPromptAction(number: string): Promise<{ ok: boolean; message?: string }> {
  const session = await getSession();
  const lang = await actionLang();
  if (!session) return { ok: false, message: translateMessage("Sign in again to continue.", lang) };
  const r = await resendPrompt(session.customerId, number);
  return { ...r, message: translateMessage(r.message, lang) };
}

/** After a declined card: a new card session on the same hold. */
export async function retryCardAction(number: string): Promise<{ ok: boolean; url?: string; message?: string }> {
  const session = await getSession();
  const lang = await actionLang();
  if (!session) return { ok: false, message: translateMessage("Sign in again to continue.", lang) };
  const r = await retryCard(session.customerId, number);
  return r.ok ? { ok: true, url: r.checkoutUrl } : { ok: false, message: translateMessage(r.message, lang) };
}

/** Test sites only: the stand-in card page approves or declines, then returns to the store like the provider would. */
export async function mockCardAction(paymentRef: string, outcome: "booked" | "cancelled"): Promise<void> {
  if (!isMockMode() || process.env.SITE_ENV === "production") return;
  const session = await getSession();
  const pay = session ? await db.payment.findFirst({ where: { erpPaymentRef: paymentRef, method: "CARD", order: { customerId: session.customerId } }, include: { order: true } }) : null;
  if (!pay) redirect("/account/orders");
  mockSetPaymentOutcome(paymentRef, outcome);
  redirect(`/checkout/status/${pay.order.number}`);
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
