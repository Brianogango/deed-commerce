"use server";


import { appliedPromo, forgetPromo } from "@/lib/promo";
import { actionLang, translateErrors, translateMessage } from "@/lib/i18n/messages";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { getBizSession } from "@/lib/business/session";
import { guestCustomer, orderAccess, rememberGuestOrder } from "@/lib/guest-checkout";
import { db } from "@/lib/db";
import { mockAdvanceOrder, mockSetPaymentOutcome, mpesaPromptsOn } from "@/lib/erp/commerce";
import { isMockMode } from "@/lib/erp/client";
import { normaliseKenyanPhone } from "@/lib/phone";
import { applyOrderEvent, type CheckoutErrors, placeOrder, resendPrompt, retryCard } from "@/lib/orders";
import { addToCart, MAX_QTY, setQuantity } from "@/lib/cart";
import { revalidateStore } from "@/lib/revalidate";

export interface CheckoutState {
  errors: CheckoutErrors;
  newTotal?: number;
}

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function placeOrderAction(_prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const session = await getSession();
  // Guest checkout: no sign-in; M-Pesa prompts the number typed, which proves they hold it.
  const guest = !session;
  // Signed in to Deed Business only: company purchases go through the portal, not a guest order (see the checkout page).
  if (guest && (await getBizSession().catch(() => null))) {
    return { errors: translateErrors({ form: "You're signed in to Deed Business. Order for your organisation there, or sign in to your personal account to buy for yourself." }, await actionLang()) };
  }
  const prompts = mpesaPromptsOn();
  if (guest && !prompts) return { errors: translateErrors({ form: "Sign in again to continue." }, await actionLang()) };
  let customerId = session?.customerId;
  if (guest) {
    const name = str(form, "contactName", 120);
    const phone = str(form, "guestPhone", 30);
    const errors: CheckoutState["errors"] = {};
    if (name.length < 2) errors.contactName = "Enter your name, as it should appear on the receipt.";
    if (!normaliseKenyanPhone(phone)) errors.mpesaPhone = "Enter the M-Pesa number that will pay, like 0712 345 678.";
    if (Object.keys(errors).length) return { errors: translateErrors(errors, await actionLang()) };
    const email = str(form, "email");
    customerId = (await guestCustomer(phone, name, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined))!.id;
  }
  const fulfilment = str(form, "fulfilment") === "delivery" ? "delivery" : "collect";
  const someoneElse = fulfilment === "collect" && str(form, "collectorWho") === "other";
  const r = await placeOrder(customerId!, {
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
    contactPhone: !guest && form.has("contactPhone") ? str(form, "contactPhone", 30) : undefined,
    collector: someoneElse ? { name: str(form, "collectorName", 120), phone: str(form, "collectorPhone", 30) } : undefined,
    receipt: str(form, "receipt") === "business" ? "business" : "personal",
    addVat: str(form, "addVat") === "yes",
    kraPin: str(form, "kraPin", 20) || undefined,
    companyName: str(form, "companyName", 160) || undefined,
    email: str(form, "email") || undefined,
    method: str(form, "method") === "card" ? "card" : str(form, "method") === "paylater" ? "paylater" : prompts ? "mpesa" : "card",
    partnerId: str(form, "partnerId", 60) || undefined,
    rateId: fulfilment === "delivery" ? str(form, "rateId", 70) || undefined : undefined,
    // An account with no phone pays from the number it gave in step 1 unless it typed another.
    mpesaPhone: guest ? str(form, "guestPhone", 30) : str(form, "mpesaPhone", 30) || str(form, "contactPhone", 30),
    guest,
    expectedTotal: Number(form.get("expectedTotal")),
    promoCode: (await appliedPromo()) ?? undefined,
  });
  if (!r.ok) {
    // A code the ERP refused (ended, used up, already used on this number) is taken off, so the next try works.
    if (r.promoRefused) {
      await forgetPromo();
      revalidateStore("/checkout");
    }
    return { errors: translateErrors(r.errors, await actionLang()), newTotal: r.newTotal };
  }
  await forgetPromo();
  if (guest) await rememberGuestOrder(r.orderNumber, (await db.order.findUniqueOrThrow({ where: { number: r.orderNumber }, select: { id: true } })).id);
  // Card or pay later: on to the provider's or partner's own page (hosts checked by the ERP client).
  redirect(r.checkoutUrl ?? `/checkout/status/${r.orderNumber}`);
}

/** Checkout basket: change a line's quantity (0 removes it). The page re-renders with the new totals. */
export async function checkoutQuantityAction(itemId: string, quantity: number): Promise<void> {
  const q = Math.floor(Number(quantity));
  if (typeof itemId !== "string" || !Number.isFinite(q)) return;
  await setQuantity(itemId, Math.max(0, Math.min(MAX_QTY, q)));
  revalidateStore("/checkout");
  revalidateStore("/cart");
}

/** "Forgot something?": add one item without leaving checkout. The same checks as any add to cart. */
export async function checkoutAddAction(productId: string): Promise<{ ok: boolean; message?: string }> {
  const r = await addToCart({ productId: String(productId).slice(0, 80) });
  if (!r.ok) return { ok: false, message: translateMessage(r.message, await actionLang()) };
  revalidateStore("/checkout");
  revalidateStore("/cart");
  return { ok: true };
}

export async function resendPromptAction(number: string): Promise<{ ok: boolean; message?: string }> {
  const access = await orderAccess(number);
  const lang = await actionLang();
  if (!access) return { ok: false, message: translateMessage("Sign in again to continue.", lang) };
  const r = await resendPrompt(access.customerId, number);
  return { ...r, message: translateMessage(r.message, lang) };
}

/** After a declined card: a new card session on the same hold. */
export async function retryCardAction(number: string): Promise<{ ok: boolean; url?: string; message?: string }> {
  const access = await orderAccess(number);
  const lang = await actionLang();
  if (!access || access.guest) return { ok: false, message: translateMessage("Sign in again to continue.", lang) };
  const r = await retryCard(access.customerId, number);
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
  const access = await orderAccess(number);
  if (!access) return null;
  return db.order.findFirst({ where: { number, customerId: access.customerId }, include: { payments: { orderBy: { createdAt: "desc" } } } });
}

/** Test sites only: play the customer's phone (enter PIN, cancel, or let it time out). */
export async function mockPaymentAction(number: string, outcome: "booked" | "cancelled" | "expired"): Promise<void> {
  if (!isMockMode() || process.env.SITE_ENV === "production") return;
  const order = await ownOrder(number);
  const ref = order?.payments.find((p) => p.status === "PENDING")?.erpPaymentRef;
  if (ref) mockSetPaymentOutcome(ref, outcome);
}

/** Test sites only: move the order one step, as ERP events would. */
export async function mockAdvanceAction(number: string): Promise<void> {
  if (!isMockMode() || process.env.SITE_ENV === "production") return;
  const order = await ownOrder(number);
  if (!order?.erpSaleOrderId) return;
  const event = mockAdvanceOrder(order.erpSaleOrderId);
  if (event) await applyOrderEvent(order.erpSaleOrderId, event);
}
