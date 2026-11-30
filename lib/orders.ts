import "server-only";

import { randomInt, randomUUID } from "node:crypto";

import type { Order, OrderState, PaymentStatus, Prisma } from "@prisma/client";

import { productHref } from "./catalog";
import { db } from "./db";
import { loadCart } from "./cart";
import { getLocations } from "./erp/client";
import { createErpOrder, createHold, ErpCommerceError, getPaymentStatus, releaseHold, requestCardPayment, requestMpesaPayment } from "./erp/commerce";
import type { ErpOrderEvent, ErpOrderState, ErpPaymentStatus } from "./erp/commerce-types";
import { normaliseKenyanPhone } from "./phone";
import { absoluteUrl } from "./site";

/**
 * Orders (§5, §6, §7). The store creates its order record, asks the ERP to
 * hold the stock (re-pricing it), create the sale order and send the M-Pesa
 * prompt. An order becomes Paid only when the ERP has booked the payment.
 */

/** Nairobi delivery (§18.3 operations task: delivery zones and fees). */
export const DELIVERY_FEE = Number(process.env.DELIVERY_FEE_NAIROBI ?? 350);
/** §5: at most 3 active holds per customer. */
export const MAX_ACTIVE_HOLDS = 3;

export interface CheckoutInput {
  fulfilment: "collect" | "delivery";
  locationId?: string;
  address?: { recipient: string; phone: string; county: string; town: string; street: string; landmark?: string };
  receipt: "personal" | "business";
  kraPin?: string;
  companyName?: string;
  email?: string;
  /** M-Pesa prompt (default) or the card provider's hosted page (§6, Phase 3). */
  method?: "mpesa" | "card";
  mpesaPhone: string;
  /** The total the customer saw on the pay button. */
  expectedTotal: number;
}

export type CheckoutErrors = Partial<Record<"fulfilment" | "locationId" | "recipient" | "phone" | "county" | "town" | "street" | "kraPin" | "companyName" | "email" | "mpesaPhone" | "form", string>>;

export type PlaceOrderResult =
  | { ok: true; orderNumber: string; /** Card: the provider's hosted page to send the customer to. */ checkoutUrl?: string }
  | { ok: false; errors: CheckoutErrors; newTotal?: number };

const KRA_PIN = /^[AP]\d{9}[A-Z]$/i;

export function validateCheckout(input: CheckoutInput): CheckoutErrors {
  const e: CheckoutErrors = {};
  if (input.fulfilment === "collect" && !input.locationId) e.locationId = "Choose where you'll collect.";
  if (input.fulfilment === "delivery") {
    const a = input.address;
    if (!a?.recipient || a.recipient.length < 2) e.recipient = "Who should the rider ask for?";
    if (!a?.phone || !normaliseKenyanPhone(a.phone)) e.phone = "Enter a Kenyan mobile number for the rider.";
    if (!a?.town) e.town = "Enter the town or estate.";
    if (!a?.street) e.street = "Enter the street or building.";
    if (!a?.county) e.county = "Choose a county.";
  }
  if (input.receipt === "business") {
    if (!input.kraPin || !KRA_PIN.test(input.kraPin)) e.kraPin = "A KRA PIN looks like P051234567X.";
    if (!input.companyName || input.companyName.length < 2) e.companyName = "Enter the company name for the invoice.";
  }
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) e.email = "That email address doesn't look right.";
  if (input.method !== "card" && !normaliseKenyanPhone(input.mpesaPhone)) e.mpesaPhone = "Enter the M-Pesa number that will pay, like 0712 345 678.";
  return e;
}

async function newOrderNumber(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const n = `DC-${randomInt(10000, 99999)}`;
    if (!(await db.order.findUnique({ where: { number: n }, select: { id: true } }))) return n;
  }
  return `DC-${Date.now().toString().slice(-7)}`;
}

export async function placeOrder(customerId: string, input: CheckoutInput): Promise<PlaceOrderResult> {
  const errors = validateCheckout(input);
  if (Object.keys(errors).length) return { ok: false, errors };

  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  const cart = await loadCart();
  const lines = cart.lines.filter((l) => l.available);
  if (!lines.length) return { ok: false, errors: { form: "Your cart is empty." } };
  if (lines.length !== cart.lines.length) return { ok: false, errors: { form: "Something in your cart is no longer available. Remove it to continue." } };

  const active = await db.order.count({ where: { customerId, state: "AWAITING_PAYMENT", holdExpiresAt: { gt: new Date() } } });
  if (active >= MAX_ACTIVE_HOLDS) return { ok: false, errors: { form: "You already have 3 payments waiting. Finish or let one expire first." } };

  const card = input.method === "card";
  // The ERP keys holds to a phone; card payers use their verified sign-in number.
  const mpesaPhone = card ? customer.phone : normaliseKenyanPhone(input.mpesaPhone)!;
  const location = input.fulfilment === "collect" ? (await getLocations()).find((l) => l.id === input.locationId) : undefined;
  if (input.fulfilment === "collect" && !location) return { ok: false, errors: { locationId: "That collection point isn't available. Choose another." } };

  // 1. Hold the stock in the ERP; the hold carries the authoritative prices (§4, §5).
  let holdResult;
  try {
    holdResult = await createHold({
      customerPhone: mpesaPhone,
      customerRef: customer.id,
      method: card ? "card" : "mpesa",
      lines: lines.map((l) => ({ productId: l.product.id, unitId: l.product.unit?.unitId, quantity: l.quantity, upgradeOptionIds: l.upgradeOptionIds })),
    });
  } catch (err) {
    console.error("[checkout] hold failed", err);
    return { ok: false, errors: { form: "We can't reach our order system right now, so we can't take payment safely. Your cart is saved and nothing has been charged." } };
  }
  if ("refusal" in holdResult) return { ok: false, errors: { form: holdResult.refusal.message } };
  const hold = holdResult.hold;

  const deliveryFee = input.fulfilment === "delivery" ? DELIVERY_FEE : 0;
  const total = hold.total + deliveryFee;
  // Checkout re-check (§4): if the price moved, stop and show the new one.
  if (total !== input.expectedTotal) {
    await releaseHold(hold.holdId).catch(() => {});
    return { ok: false, errors: { form: `The price has changed since you added this. The new total is KES ${total.toLocaleString("en-KE")}. Check it and pay again.` }, newTotal: total };
  }

  const number = await newOrderNumber();
  const idempotencyKey = randomUUID();
  // A5.3: the cart came from an agent's payment link, so the sale is the agent's.
  const cartRow = cart.cartId ? await db.cart.findUnique({ where: { id: cart.cartId }, select: { agentLinkId: true } }) : null;
  const agentLink = cartRow?.agentLinkId ? await db.agentPaymentLink.findUnique({ where: { id: cartRow.agentLinkId } }) : null;
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(" ") || "Deed customer";
  const upgraded = lines.some((l) => l.upgrades.length);

  const order = await db.order.create({
    data: {
      number,
      customerId,
      state: "AWAITING_PAYMENT",
      fulfilment: input.fulfilment === "collect" ? "COLLECT" : "DELIVERY",
      collectionPointId: location?.id,
      deliveryAddress: input.address ? (input.address as unknown as Prisma.InputJsonValue) : undefined,
      contactName: name,
      contactPhone: customer.phone,
      contactEmail: input.email || customer.email,
      kraPin: input.receipt === "business" ? input.kraPin!.toUpperCase() : null,
      companyName: input.receipt === "business" ? input.companyName : null,
      receiptType: input.receipt,
      subtotal: hold.total,
      deliveryFee,
      discount: hold.lines.reduce((n, l) => n + (l.referencePrice ? (l.referencePrice - l.unitPrice) * l.quantity : 0), 0),
      total,
      erpHoldId: hold.holdId,
      holdExpiresAt: new Date(hold.expiresAt),
      idempotencyKey,
      agentCode: agentLink?.agentId,
      readyAt: upgraded ? new Date(Date.now() + 86_400_000) : null,
      items: {
        create: lines.map((l) => {
          const hl = hold.lines.find((h) => h.productId === l.product.id)!;
          return {
            erpProductId: l.product.id,
            erpUnitId: l.product.unit?.unitId,
            serialMasked: l.product.unit?.passport.serialMasked,
            sellingMode: l.product.mode === "deed_renewed" ? "DEED_RENEWED" : "NEW_STOCKED",
            name: l.product.unit ? `${l.product.name.split(" — ")[0]} · Grade ${l.product.unit.passport.grade}` : l.product.name,
            productPath: productHref(l.product),
            imageUrl: l.product.images[0]?.url,
            keySpecs: l.product.unit ? l.product.name.split(" — ")[1] : l.product.keySpecs.join(" · "),
            upgradeOptionIds: l.upgradeOptionIds,
            quantity: hl.quantity,
            unitPrice: hl.unitPrice,
            lineTotal: hl.unitPrice * hl.quantity,
            campaignId: hl.campaignId,
            warrantyMonths: l.product.warranty.months,
            warrantyProvider: l.product.warranty.provider,
          };
        }),
      },
      events: { create: { state: "AWAITING_PAYMENT", note: "Order created; items held while you pay", occurredAt: new Date() } },
    },
  });

  // 2. Create the ERP sale order (idempotent), then 3. send the prompt.
  try {
    const { erpOrderId } = await createErpOrder({
      idempotencyKey,
      holdId: hold.holdId,
      storeOrderNumber: number,
      customer: { phone: customer.phone, name, email: order.contactEmail ?? undefined, kraPin: order.kraPin ?? undefined, company: order.companyName ?? undefined },
      fulfilment:
        input.fulfilment === "collect"
          ? { type: "collect", locationId: location!.id }
          : { type: "delivery", address: { ...input.address!, phone: normaliseKenyanPhone(input.address!.phone)! }, fee: deliveryFee },
      lines: hold.lines,
      total,
      agentId: agentLink?.agentId,
    });
    await db.order.update({ where: { id: order.id }, data: { erpSaleOrderId: erpOrderId, syncStatus: "SYNCED" } });
    if (agentLink) {
      await db.agentPaymentLink.update({ where: { id: agentLink.id }, data: { orderNumber: number } });
      await db.cart.update({ where: { id: cart.cartId! }, data: { agentLinkId: null } });
    }
    if (card) {
      const checkoutUrl = await startCardPayment(order.id, erpOrderId, number, total);
      return { ok: true, orderNumber: number, checkoutUrl };
    }
    await sendPrompt(order.id, erpOrderId, number, mpesaPhone, total, false);
  } catch (err) {
    console.error("[checkout] ERP order or payment request failed", err);
    await releaseHold(hold.holdId).catch(() => {});
    await db.order.update({ where: { id: order.id }, data: { state: "CANCELLED", syncStatus: "FAILED", syncError: (err as Error).message.slice(0, 500) } });
    return { ok: false, errors: { form: "We can't reach our order system right now, so we can't take payment safely. Your cart is saved and nothing has been charged." } };
  }
  return { ok: true, orderNumber: number };
}

/** Any other attempt still waiting is superseded by a new one (the ERP cancels it on its side too). */
async function supersedeWaiting(orderId: string, keepRef?: string) {
  await db.payment.updateMany({ where: { orderId, status: "PENDING", NOT: keepRef ? { erpPaymentRef: keepRef } : undefined }, data: { status: "CANCELLED", failureReason: "Replaced by a new attempt" } });
}

/** Opens a card session with the provider through the ERP and returns its hosted page. */
async function startCardPayment(orderId: string, erpOrderId: string, number: string, amount: number): Promise<string> {
  const r = await requestCardPayment({ erpOrderId, orderNumber: number, amount, returnUrl: absoluteUrl(`/checkout/status/${number}`) });
  await supersedeWaiting(orderId);
  await db.payment.create({ data: { orderId, method: "CARD", amount, erpPaymentRef: r.paymentRef, checkoutUrl: r.checkoutUrl, status: "PENDING" } });
  await db.order.update({ where: { id: orderId }, data: { holdExpiresAt: new Date(r.holdExpiresAt) } });
  return r.checkoutUrl;
}

/** Card again after a decline, on the same hold or confirmed-price window. */
export async function retryCard(customerId: string, number: string): Promise<{ ok: true; checkoutUrl: string } | { ok: false; message: string }> {
  const order = await db.order.findFirst({ where: { number, customerId } });
  if (!order || order.state !== "AWAITING_PAYMENT" || !order.erpSaleOrderId) return { ok: false, message: "This order can't be paid any more." };
  const until = order.priceValidUntil ?? order.holdExpiresAt;
  if (!until || until.getTime() < Date.now()) return { ok: false, message: "The hold has ended. Start again from your cart." };
  try {
    return { ok: true, checkoutUrl: await startCardPayment(order.id, order.erpSaleOrderId, order.number, order.total) };
  } catch (err) {
    console.error("[payments] card session failed", err);
    return { ok: false, message: "The card page isn't available right now. Try M-Pesa, or try again in a minute." };
  }
}

async function sendPrompt(orderId: string, erpOrderId: string, number: string, phone: string, amount: number, resend: boolean) {
  const r = await requestMpesaPayment({ erpOrderId, orderNumber: number, phone, amount, resend });
  await supersedeWaiting(orderId, r.paymentRef);
  const existing = await db.payment.findUnique({ where: { erpPaymentRef: r.paymentRef } });
  if (existing) {
    await db.payment.update({ where: { id: existing.id }, data: { resendCount: { increment: 1 }, status: "PENDING" } });
  } else {
    await db.payment.create({ data: { orderId, method: "MPESA_STK", phone, amount, erpPaymentRef: r.paymentRef, status: "PENDING" } });
  }
  await db.order.update({ where: { id: orderId }, data: { holdExpiresAt: new Date(r.holdExpiresAt) } });
}

/** "No prompt? Send it again": one resend extends the hold by 5 minutes (§5). After a failure, a fresh prompt on the same hold. */
export async function resendPrompt(customerId: string, number: string): Promise<{ ok: boolean; message?: string }> {
  const order = await db.order.findFirst({ where: { number, customerId }, include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!order || order.state !== "AWAITING_PAYMENT" || !order.erpSaleOrderId) return { ok: false, message: "This order can't be paid any more." };
  if (!order.holdExpiresAt || order.holdExpiresAt.getTime() < Date.now()) return { ok: false, message: "The hold has ended. Start again from your cart." };
  const last = order.payments[0];
  // From a card attempt, "Pay by M-Pesa instead" sends a fresh prompt.
  const pending = last?.status === "PENDING" && last.method === "MPESA_STK";
  if (pending && last.resendCount >= 1) return { ok: false, message: "We've already sent it again. Use the paybill number, or wait for the prompt." };
  await sendPrompt(order.id, order.erpSaleOrderId, order.number, (last?.method === "MPESA_STK" ? last.phone : null) ?? order.contactPhone, order.total, pending);
  return { ok: true };
}

// ---------------------------------------------------------------- applying ERP results (applied once)

const PAYMENT_STATUS: Record<ErpPaymentStatus, PaymentStatus> = {
  pending: "PENDING",
  booked: "BOOKED",
  failed: "FAILED",
  cancelled: "CANCELLED",
  expired: "EXPIRED",
};

/** Asks the ERP about a waiting payment and applies the answer. "Paid" only from the ERP, never a callback alone. */
export async function refreshPayment(order: Order & { payments: { id: string; erpPaymentRef: string | null; status: PaymentStatus }[] }) {
  const pay = order.payments.find((p) => p.status === "PENDING" && p.erpPaymentRef);
  if (!pay) {
    // No prompt waiting: the hold may simply have run out.
    if (order.state === "AWAITING_PAYMENT" && (order.priceValidUntil ?? order.holdExpiresAt) && (order.priceValidUntil ?? order.holdExpiresAt)!.getTime() < Date.now()) await expireOrder(order.id);
    return;
  }
  try {
    const s = await getPaymentStatus(pay.erpPaymentRef!);
    await applyPaymentStatus(pay.erpPaymentRef!, s.status, s.mpesaReceipt, s.failureReason, s.cardSummary);
  } catch (err) {
    if (err instanceof ErpCommerceError) console.warn("[payments] status check failed", err.message);
    else throw err;
  }
}

export async function applyPaymentStatus(paymentRef: string, status: ErpPaymentStatus, receipt?: string, failureReason?: string, cardSummary?: string) {
  const pay = await db.payment.findUnique({ where: { erpPaymentRef: paymentRef }, include: { order: true } });
  if (!pay || pay.status === PAYMENT_STATUS[status] || pay.status === "BOOKED") return;
  await db.payment.update({ where: { id: pay.id }, data: { status: PAYMENT_STATUS[status], mpesaReceipt: receipt ?? pay.mpesaReceipt, cardSummary: cardSummary?.slice(0, 40) ?? pay.cardSummary, failureReason: failureReason ?? null } });

  if (status === "booked") {
    const order = pay.order;
    // A late payment after expiry is still booked by the ERP; it decides Paid or Paid · needs resolution via order events.
    const state: OrderState = order.state === "PAYMENT_EXPIRED" ? "PAID_NEEDS_RESOLUTION" : "PAID";
    await db.order.update({ where: { id: order.id }, data: { state, paidAt: new Date() } });
    const note =
      pay.method === "CARD"
        ? `Card payment${cardSummary ? ` (${cardSummary.slice(0, 40)})` : ""} confirmed by the card provider`
        : receipt
          ? `M-Pesa ${maskReceipt(receipt)} confirmed with Safaricom`
          : "Payment confirmed with Safaricom";
    await db.orderEvent.create({ data: { orderId: order.id, state, note, occurredAt: new Date() } });
    await clearPurchasedFromCart(order.customerId, order.id);
  }
  if (status === "expired") await expireOrder(pay.orderId);
}

async function expireOrder(orderId: string) {
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o || o.state !== "AWAITING_PAYMENT") return;
  // Confirm-then-pay: a missed prompt doesn't end the order while the confirmed price still holds (A2.8).
  if (o.priceValidUntil && o.priceValidUntil.getTime() > Date.now()) return;
  await db.order.update({ where: { id: orderId }, data: { state: "PAYMENT_EXPIRED" } });
  await db.orderEvent.create({ data: { orderId, state: "PAYMENT_EXPIRED", note: "The hold ended without payment; items were released", occurredAt: new Date() } });
}

async function clearPurchasedFromCart(customerId: string, orderId: string) {
  const items = await db.orderItem.findMany({ where: { orderId }, select: { erpProductId: true } });
  const carts = await db.cart.findMany({ where: { customerId, mergedIntoId: null }, select: { id: true } });
  await db.cartItem.deleteMany({ where: { cartId: { in: carts.map((c) => c.id) }, erpProductId: { in: items.map((i) => i.erpProductId) } } });
}

/** What the payment screen needs about the latest attempt; never card numbers, only the provider's summary. */
export function paymentView(pay: { status: PaymentStatus; method: string; mpesaReceipt: string | null; cardSummary: string | null; checkoutUrl: string | null; resendCount: number } | undefined) {
  if (!pay) return null;
  return {
    status: pay.status,
    method: pay.method === "CARD" ? ("card" as const) : ("mpesa" as const),
    receipt: pay.mpesaReceipt ? maskReceipt(pay.mpesaReceipt) : null,
    cardSummary: pay.cardSummary,
    checkoutUrl: pay.status === "PENDING" ? pay.checkoutUrl : null,
    resends: pay.resendCount,
  };
}

/** How a paid order was paid, for receipts and refund wording ("back to your card"). */
export async function paidBy(orderId: string): Promise<{ method: "card" | "mpesa"; label: string; phone?: string }> {
  const p = await db.payment.findFirst({ where: { orderId, status: "BOOKED" }, orderBy: { updatedAt: "desc" } });
  if (p?.method === "CARD") return { method: "card", label: p.cardSummary ? `your card (${p.cardSummary})` : "your card" };
  return { method: "mpesa", label: "M-Pesa", phone: p?.phone ?? undefined };
}

export function maskReceipt(r: string): string {
  return `${r.slice(0, 4)}••••••`;
}

const ORDER_STATE: Record<ErpOrderState, OrderState> = {
  awaiting_vendor_confirmation: "AWAITING_VENDOR_CONFIRMATION",
  unavailable: "UNAVAILABLE",
  ordered_from_vendor: "ORDERED_FROM_VENDOR",
  awaiting_payment: "AWAITING_PAYMENT",
  payment_expired: "PAYMENT_EXPIRED",
  paid: "PAID",
  paid_needs_resolution: "PAID_NEEDS_RESOLUTION",
  preparing: "PREPARING",
  ready_to_collect: "READY_TO_COLLECT",
  uncollected: "UNCOLLECTED",
  out_for_delivery: "OUT_FOR_DELIVERY",
  delivery_failed: "DELIVERY_FAILED",
  collected: "COLLECTED",
  delivered: "DELIVERED",
  completed: "COMPLETED",
  cancelled: "CANCELLED",
  refunded: "REFUNDED",
  partly_refunded: "PARTLY_REFUNDED",
  return_requested: "RETURN_REQUESTED",
};

/** order.status_changed from the ERP (§11). Each event is applied once. */
export async function applyOrderEvent(erpOrderId: string, e: ErpOrderEvent) {
  const order = await db.order.findUnique({ where: { erpSaleOrderId: erpOrderId } });
  if (!order) return false;
  if (await db.orderEvent.findUnique({ where: { erpEventId: e.eventId } })) return true;
  const state = ORDER_STATE[e.state];
  if (!state) return false;
  await db.$transaction([
    db.order.update({
      where: { id: order.id },
      data: {
        state,
        ...(e.collectionCode ? { collectionCode: e.collectionCode } : {}),
        ...(e.collectBy ? { collectBy: new Date(e.collectBy) } : {}),
        ...(e.invoiceNumber ? { invoiceNumber: e.invoiceNumber } : {}),
        ...(e.priceValidUntil ? { priceValidUntil: new Date(e.priceValidUntil), holdExpiresAt: new Date(e.priceValidUntil) } : {}),
        ...(state === "PAID" && !order.paidAt ? { paidAt: new Date(e.at) } : {}),
      },
    }),
    db.orderEvent.create({ data: { orderId: order.id, state, note: e.note, erpEventId: e.eventId, occurredAt: new Date(e.at) } }),
  ]);
  return true;
}
