import "server-only";

import { expressMinutes } from "./express";
import { shopRules } from "./shop-rules";

import { randomInt, randomUUID } from "node:crypto";

import type { Order, OrderState, PaymentStatus, Prisma } from "@prisma/client";

import { productHref } from "./catalog";
import { db } from "./db";
import { loadCart } from "./cart";
import { getDeliveryRates, getLocations, isMockMode } from "./erp/client";
import { GUEST_HOLDS_PER_PHONE, guestOrderLink } from "./guest-checkout";
import { cardSwitchedOn, createErpOrder, createHold, ErpCommerceError, getPaymentStatus, releaseHold, requestCardPayment, requestMpesaPayment } from "./erp/commerce";
import { financingSwitchedOn, getFinancingOffers, startFinancing } from "./erp/financing";
import type { ErpOrderEvent, ErpOrderState, ErpPaymentStatus } from "./erp/commerce-types";
import { normaliseKenyanPhone } from "./phone";
import { holdLinesOf } from "./promo";
import { absoluteUrl } from "./site";
import { sendSms } from "./sms";
import { assignOrderUnits, type ErpOrderUnit } from "./order-units";
import { sendEmailQuietly } from "./email";
import { seller } from "./seller";
import { fullName } from "./format";
import { linesVat, VAT_RATE } from "./business/vat";
import { collectionAt, collectionContext } from "./collection";
import { collectionDate } from "./hours";
import type { Location, Product } from "./erp/types";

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
  address?: { recipient: string; phone: string; county: string; town: string; street: string; building?: string; landmark?: string; instructions?: string };
  /** Delivery: the area the customer picked from the ERP's delivery rates (its fee is charged). */
  rateId?: string;
  /** The name on the receipt and collection pass; defaults to the account's name. */
  contactName?: string;
  /** Someone else collects for the customer: the point checks this name on their ID. */
  collector?: { name: string; phone: string };
  receipt: "personal" | "business";
  /** Prices are without VAT; the customer asked to add 16% VAT on the items. */
  addVat?: boolean;
  kraPin?: string;
  companyName?: string;
  email?: string;
  /** M-Pesa prompt (default), the card provider's hosted page (§6, Phase 3) or a pay-later partner (A3.8, Phase 4). */
  method?: "mpesa" | "card" | "paylater";
  /** Pay later: the partner the customer chose, from the offers for this basket. */
  partnerId?: string;
  mpesaPhone: string;
  /** The total the customer saw on the pay button. */
  expectedTotal: number;
  /** A promo code applied in the cart (lib/promo.ts). */
  promoCode?: string;
  /** Paid without signing in: M-Pesa only, prompted on the customer's own number. */
  guest?: boolean;
  /**
   * An account opened by email or Google has no phone yet: the number for order SMS and, for card
   * or financing, the one the ERP keys the hold to. Kept on the order only, not the account.
   */
  contactPhone?: string;
}

export type CheckoutErrors = Partial<Record<"fulfilment" | "locationId" | "contactName" | "contactPhone" | "rateId" | "collectorName" | "collectorPhone" | "recipient" | "phone" | "county" | "town" | "street" | "kraPin" | "companyName" | "email" | "mpesaPhone" | "form", string>>;

export type PlaceOrderResult =
  | { ok: true; orderNumber: string; /** Card or pay later: the provider's or partner's own page to send the customer to. */ checkoutUrl?: string }
  | { ok: false; errors: CheckoutErrors; newTotal?: number; /** The ERP refused the promo code: the action forgets it. */ promoRefused?: boolean };

const KRA_PIN = /^[AP]\d{9}[A-Z]$/i;

export function validateCheckout(input: CheckoutInput): CheckoutErrors {
  const e: CheckoutErrors = {};
  if (input.contactName !== undefined && input.contactName.trim().length < 2) e.contactName = "Enter your name, as it should appear on the receipt.";
  if (input.contactPhone !== undefined && !normaliseKenyanPhone(input.contactPhone)) e.contactPhone = "Enter your Kenyan mobile number, like 0712 345 678.";
  if (input.fulfilment === "collect" && !input.locationId) e.locationId = "Choose where you'll collect.";
  if (input.fulfilment === "collect" && input.collector) {
    if (input.collector.name.trim().length < 2) e.collectorName = "Enter the name on their ID.";
    if (!normaliseKenyanPhone(input.collector.phone)) e.collectorPhone = "Enter their Kenyan mobile number, like 0712 345 678.";
  }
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
  if ((input.method ?? "mpesa") === "mpesa" && !normaliseKenyanPhone(input.mpesaPhone)) e.mpesaPhone = "Enter the M-Pesa number that will pay, like 0712 345 678.";
  return e;
}

async function newOrderNumber(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const n = `DC-${randomInt(10000, 99999)}`;
    if (!(await db.order.findUnique({ where: { number: n }, select: { id: true } }))) return n;
  }
  return `DC-${Date.now().toString().slice(-7)}`;
}

/** `days` working days (Monday to Friday) after `from`. */
/** When a shop collection is ready: null when it is ready now, the next open day otherwise. */
function shopReadyAt(location: Location, lines: Array<{ product: Product; quantity: number }>, upgraded: boolean): Date | null {
  const ctx = collectionContext();
  const day = collectionAt(location, lines, upgraded ? 1 : 0, ctx);
  if (!day) return upgraded ? new Date(ctx.now.getTime() + 86_400_000) : null;
  return day.offset === 0 && day.from === null ? null : collectionDate(day, ctx.now);
}

export function addWorkingDays(from: Date, days: number): Date {
  const d = new Date(from);
  let left = Math.max(0, Math.floor(days));
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) left -= 1;
  }
  return d;
}

/** The delivery fee for the area chosen, or the flat fee when the ERP serves no rates. */
export async function deliveryChoice(rateId: string | undefined): Promise<{ fee: number; rateId?: string; place?: string } | { error: string }> {
  const rates = await getDeliveryRates().catch((err) => {
    console.error("[checkout] delivery rates unavailable", err);
    return null;
  });
  if (rates === null) return { error: "We can't load delivery areas right now. Collect instead, or try again shortly." };
  if (!rates.length) return { fee: DELIVERY_FEE };
  const rate = rates.find((r) => r.id === rateId);
  if (!rate) return { error: rateId ? "We no longer deliver to that area online. Choose another, or collect instead." : "Choose your delivery area." };
  return { fee: rate.price, rateId: rate.id, place: rate.place };
}

export async function placeOrder(customerId: string, input: CheckoutInput): Promise<PlaceOrderResult> {
  if ((input.method ?? "mpesa") === "mpesa" && !isMockMode() && process.env.SITE_ENV !== "production") {
    return { ok: false, errors: { form: "M-Pesa is disabled on this test site." } };
  }
  const errors = validateCheckout(input);
  if (Object.keys(errors).length) return { ok: false, errors };

  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  const cart = await loadCart();
  const lines = cart.lines.filter((l) => l.available);
  if (!lines.length) return { ok: false, errors: { form: "Your cart is empty." } };
  if (lines.length !== cart.lines.length) return { ok: false, errors: { form: "Something in your cart is no longer available. Remove it to continue." } };

  if (input.guest && input.method !== undefined && input.method !== "mpesa") return { ok: false, errors: { form: "Sign in with email or Google to pay by card or financing." } };
  if (input.guest && (await db.order.count({ where: { customerId, guestCheckout: true, state: "AWAITING_PAYMENT", holdExpiresAt: { gt: new Date() } } })) >= GUEST_HOLDS_PER_PHONE) {
    return { ok: false, errors: { form: "There's already a payment waiting on this number. Finish it on the phone, or wait a few minutes." } };
  }
  const active = await db.order.count({ where: { customerId, state: "AWAITING_PAYMENT", holdExpiresAt: { gt: new Date() } } });
  if (active >= MAX_ACTIVE_HOLDS) return { ok: false, errors: { form: "You already have 3 payments waiting. Finish or let one expire first." } };

  const card = input.method === "card";
  const later = input.method === "paylater";
  // Card waits for a card provider, financing for a signed-up partner; until then no order can use them.
  if (card && !cardSwitchedOn()) return { ok: false, errors: { form: "Card payments aren't available yet. Pay by M-Pesa instead." } };
  if (later && !financingSwitchedOn()) return { ok: false, errors: { form: "Financing isn't available yet. Pay by M-Pesa or card instead." } };
  // The ERP keys holds to a phone; card and pay-later customers use their verified sign-in number.
  // A guest is prompted on their own number: paying is what proves they hold it.
  // An email or Google account without a phone gives one at checkout (contactPhone).
  const phone = customer.phone ?? normaliseKenyanPhone(input.contactPhone ?? "");
  if (!phone) return { ok: false, errors: { contactPhone: "Enter your Kenyan mobile number, like 0712 345 678." } };
  const mpesaPhone = card || later || input.guest ? phone : normaliseKenyanPhone(input.mpesaPhone)!;
  const location = input.fulfilment === "collect" ? (await getLocations()).find((l) => l.id === input.locationId) : undefined;
  if (input.fulfilment === "collect" && !location) return { ok: false, errors: { locationId: "That collection point isn't available. Choose another." } };
  // Delivery: the fee of the area chosen from the ERP's rates; the flat fee only when the ERP has none.
  const delivery = input.fulfilment === "delivery" ? await deliveryChoice(input.rateId) : null;
  if (delivery && "error" in delivery) return { ok: false, errors: { rateId: delivery.error } };

  // 1. Hold the stock in the ERP; the hold carries the authoritative prices (§4, §5).
  let holdResult;
  try {
    holdResult = await createHold({
      customerPhone: mpesaPhone,
      customerRef: customer.id,
      method: card ? "card" : "mpesa",
      lines: holdLinesOf(lines),
      // The ERP checks the code again with this phone and takes it off the held prices.
      ...(input.promoCode ? { promoCode: input.promoCode } : {}),
    });
  } catch (err) {
    console.error("[checkout] hold failed", err);
    return { ok: false, errors: { form: "We can't reach our order system right now, so we can't take payment safely. Your cart is saved and nothing has been charged." } };
  }
  if ("refusal" in holdResult) return { ok: false, errors: { form: holdResult.refusal.message }, ...(holdResult.refusal.reason === "promo_invalid" ? { promoRefused: true } : {}) };
  const hold = holdResult.hold;

  const deliveryFee = delivery ? delivery.fee : 0;
  // Prices are without VAT; it is added on the items only when the customer asks for it.
  // 16% per held line (a Deed Care+ plan is its own line), rounded as the ERP rounds its invoice lines.
  const vatAmount = input.addVat ? linesVat(hold.lines) : 0;
  const total = hold.total + deliveryFee + vatAmount;
  // Checkout re-check (§4): if the price moved, stop and show the new one.
  if (total !== input.expectedTotal) {
    await releaseHold(hold.holdId).catch(() => {});
    return { ok: false, errors: { form: `The price has changed since you added this. The new total is KES ${total.toLocaleString("en-KE")}. Check it and pay again.` }, newTotal: total };
  }

  // Pay later: the partner must still accept this basket at the held prices (A3.8).
  const partner = later ? (await getFinancingOffers({ lines: hold.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })), total }).catch(() => [])).find((o) => o.partnerId === input.partnerId) : undefined;
  if (later && !partner) {
    await releaseHold(hold.holdId).catch(() => {});
    return { ok: false, errors: { form: "Pay later isn't available for this order any more. Pay by M-Pesa or card instead." } };
  }

  const number = await newOrderNumber();
  const idempotencyKey = randomUUID();
  // A5.3: the cart came from an agent's payment link, so the sale is the agent's.
  const cartRow = cart.cartId ? await db.cart.findUnique({ where: { id: cart.cartId }, select: { agentLinkId: true } }) : null;
  const agentLink = cartRow?.agentLinkId ? await db.agentPaymentLink.findUnique({ where: { id: cartRow.agentLinkId } }) : null;
  const name = input.contactName?.trim() || fullName(customer) || "Deed customer";
  const collector = input.fulfilment === "collect" && input.collector ? { name: input.collector.name.trim(), phone: normaliseKenyanPhone(input.collector.phone)! } : undefined;
  const upgraded = lines.some((l) => l.upgrades.length);
  // The final hold may differ from the catalogue. Keep the slowest special order
  // and never turn an express enquiry into a guaranteed collection timestamp.
  const sourced = hold.lines.flatMap(h => {
    if (!h.sourced) return [];
    const offer = lines.find(l => l.product.id === h.productId)?.product.vendorOption;
    const sameRange = offer && offer.leadTimeDaysMin === h.sourced.leadTimeDaysMin && offer.leadTimeDaysMax === h.sourced.leadTimeDaysMax;
    return [{ ...h.sourced, leadTimeMinutes: h.sourced.leadTimeMinutes ?? (sameRange ? offer.leadTimeMinutes : undefined) }];
  });
  const orderedIn = Math.max(0, ...sourced.map(v => expressMinutes(v) ? 0 : v.leadTimeDaysMax));
  const pendingExpress = sourced.length > 0 && !orderedIn && sourced.some(v => expressMinutes(v));

  const order = await db.order.create({
    data: {
      number,
      customerId,
      state: "AWAITING_PAYMENT",
      fulfilment: input.fulfilment === "collect" ? "COLLECT" : "DELIVERY",
      collectionPointId: location?.id,
      deliveryAddress: input.address ? ({ ...input.address, ...(delivery && "place" in delivery && delivery.place ? { area: delivery.place } : {}) } as unknown as Prisma.InputJsonValue) : undefined,
      guestCheckout: Boolean(input.guest),
      cartId: cart.cartId,
      collectorName: collector?.name,
      collectorPhone: collector?.phone,
      contactName: name,
      contactPhone: phone,
      contactEmail: input.email || customer.email,
      kraPin: input.receipt === "business" ? input.kraPin!.toUpperCase() : null,
      companyName: input.receipt === "business" ? input.companyName : null,
      receiptType: input.receipt,
      subtotal: hold.total,
      deliveryFee,
      vatAmount,
      discount: hold.lines.reduce((n, l) => n + (l.referencePrice ? (l.referencePrice - l.unitPrice) * l.quantity : 0), 0),
      total,
      erpHoldId: hold.holdId,
      holdExpiresAt: new Date(hold.expiresAt),
      idempotencyKey,
      agentCode: agentLink?.agentId,
      // Something ordered in: ready after the slowest vendor's working days. At a shop: its next open day
      // (hours, holidays, cut-off, stock at the other location, an upgrade's day); null when it's ready now.
      readyAt: pendingExpress ? null : orderedIn ? addWorkingDays(new Date(), orderedIn) : location?.kind === "shop" ? shopReadyAt(location, lines, upgraded) : upgraded ? new Date(Date.now() + 86_400_000) : null,
      items: {
        // One item per hold line: a cart line can be part from Deed's stock and part ordered in.
        create: lines.flatMap((l) => {
          const held = hold.lines.filter((h) => h.productId === l.product.id && !h.care);
          // The ERP's Deed Care+ line for this unit is kept with it, so the items add up to the hold.
          const careLine = hold.lines.find((h) => h.care && h.productId === `${l.product.id}#care`);
          return held.map((hl, i) => {
            const unitPrice = hl.unitPrice + (i === 0 ? (careLine?.unitPrice ?? 0) : 0);
            return {
              erpProductId: l.product.id,
              erpUnitId: l.product.unit?.unitId,
              serialMasked: l.product.unit?.passport.serialMasked,
              sellingMode: hl.sourced ? (l.product.mode === "vendor_refurbished" ? "VENDOR_REFURBISHED" as const : "NEW_VENDOR" as const) : l.product.mode === "deed_renewed" ? "DEED_RENEWED" as const : "NEW_STOCKED" as const,
              name: l.product.unit ? `${l.product.name.split(" — ")[0]} · Grade ${l.product.unit.passport.grade}` : l.product.name,
              productPath: productHref(l.product),
              imageUrl: l.product.images[0]?.url,
              keySpecs: l.product.unit ? l.product.name.split(" — ")[1] : l.product.keySpecs.join(" · "),
              upgradeOptionIds: l.upgradeOptionIds,
              quantity: hl.quantity,
              unitPrice,
              lineTotal: unitPrice * hl.quantity,
              campaignId: hl.campaignId,
              // Deed Care+ extends the Deed warranty to the plan's total months.
              warrantyMonths: l.care?.months ?? (hl.sourced ? l.product.vendorOption?.warranty.months : undefined) ?? l.product.warranty.months,
              warrantyProvider: hl.sourced ? (l.product.vendorOption?.warranty.provider ?? l.product.warranty.provider) : l.product.warranty.provider,
            };
          });
        }),
      },
      events: { create: { state: "AWAITING_PAYMENT", note: pendingExpress ? "Stock and collection time to be confirmed" : orderedIn ? `Order created; ready in ${orderedIn} working days once paid` : "Order created; items held while you pay", occurredAt: new Date() } },
    },
  });

  // 2. Create the ERP sale order (idempotent), then 3. send the prompt.
  try {
    const { erpOrderId } = await createErpOrder({
      idempotencyKey,
      holdId: hold.holdId,
      storeOrderNumber: number,
      customer: { phone, name, email: order.contactEmail ?? undefined, kraPin: order.kraPin ?? undefined, company: order.companyName ?? undefined },
      fulfilment:
        input.fulfilment === "collect"
          ? { type: "collect", locationId: location!.id, ...(collector ? { collector } : {}) }
          : { type: "delivery", address: { ...input.address!, phone: normaliseKenyanPhone(input.address!.phone)! }, fee: deliveryFee, ...(delivery?.rateId ? { rateId: delivery.rateId } : {}) },
      lines: hold.lines,
      ...(vatAmount ? { vat: { rate: VAT_RATE, amount: vatAmount } } : {}),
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
    if (partner) {
      // The partner's own application page shows its terms; the hold lasts while it decides.
      const f = await startFinancing({ erpOrderId, orderNumber: number, partnerId: partner.partnerId, customerPhone: phone, total, returnUrl: absoluteUrl(`/account/financing?order=${number}`) });
      await db.financingApplication.create({ data: { customerId, orderId: order.id, erpApplicationId: f.applicationId, partnerName: partner.partnerName } });
      await db.order.update({ where: { id: order.id }, data: { holdExpiresAt: new Date(f.holdExpiresAt), priceValidUntil: new Date(f.holdExpiresAt) } });
      await db.orderEvent.create({ data: { orderId: order.id, state: "AWAITING_PAYMENT", note: `Application sent to ${partner.partnerName}`, occurredAt: new Date() } });
      return { ok: true, orderNumber: number, checkoutUrl: f.applyUrl };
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
  // Pesapal returns into the frame on the shop's card page; /api/card-return lifts the customer out to the status page.
  const r = await requestCardPayment({ erpOrderId, orderNumber: number, amount, returnUrl: absoluteUrl(`/api/card-return/${number}`) });
  await supersedeWaiting(orderId);
  await db.payment.create({ data: { orderId, method: "CARD", amount, erpPaymentRef: r.paymentRef, checkoutUrl: r.checkoutUrl, status: "PENDING" } });
  await db.order.update({ where: { id: orderId }, data: { holdExpiresAt: new Date(r.holdExpiresAt) } });
  // The real provider's form opens inside the shop's own card page; the test stand-in is already a shop page.
  return isMockMode() ? r.checkoutUrl : `/checkout/card/${number}`;
}

/** Card again after a decline, on the same hold or confirmed-price window. */
export async function retryCard(customerId: string, number: string): Promise<{ ok: true; checkoutUrl: string } | { ok: false; message: string }> {
  const order = await db.order.findFirst({ where: { number, customerId }, include: { financing: { select: { id: true } } } });
  if (!order || order.state !== "AWAITING_PAYMENT" || !order.erpSaleOrderId || order.financing) return { ok: false, message: "This order can't be paid any more." };
  const until = order.priceValidUntil ?? order.holdExpiresAt;
  if (!until || until.getTime() < Date.now()) return { ok: false, message: "The hold has ended. Start again from your cart." };
  try {
    return { ok: true, checkoutUrl: await startCardPayment(order.id, order.erpSaleOrderId, order.number, order.total) };
  } catch (err) {
    console.error("[payments] card session failed", err);
    return { ok: false, message: "The card page isn't available right now. Try M-Pesa, or try again in a minute." };
  }
}

export async function sendPrompt(orderId: string, erpOrderId: string, number: string, phone: string, amount: number, resend: boolean): Promise<string> {
  const r = await requestMpesaPayment({ erpOrderId, orderNumber: number, phone, amount, resend });
  await supersedeWaiting(orderId, r.paymentRef);
  const existing = await db.payment.findUnique({ where: { erpPaymentRef: r.paymentRef } });
  if (existing) {
    await db.payment.update({ where: { id: existing.id }, data: { resendCount: { increment: 1 }, status: "PENDING" } });
  } else {
    await db.payment.create({ data: { orderId, method: "MPESA_STK", phone, amount, erpPaymentRef: r.paymentRef, status: "PENDING" } });
  }
  // Pay later keeps its longer window while the partner decides; a deposit prompt doesn't shorten it.
  const fin = await db.financingApplication.findUnique({ where: { orderId }, select: { id: true } });
  if (!fin) await db.order.update({ where: { id: orderId }, data: { holdExpiresAt: new Date(r.holdExpiresAt) } });
  return r.paymentRef;
}

/** "No prompt? Send it again": one resend extends the hold by 5 minutes (§5). After a failure, a fresh prompt on the same hold. */
export async function resendPrompt(customerId: string, number: string): Promise<{ ok: boolean; message?: string }> {
  const order = await db.order.findFirst({ where: { number, customerId }, include: { payments: { orderBy: { createdAt: "desc" }, take: 1 }, financing: { select: { id: true } } } });
  if (!order || order.state !== "AWAITING_PAYMENT" || !order.erpSaleOrderId) return { ok: false, message: "This order can't be paid any more." };
  // Pay later: only the deposit is paid by M-Pesa, from the pay-later page.
  if (order.financing) return { ok: false, message: "This order is paid through your pay-later partner. Pay the deposit from your account's pay-later page." };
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

  // Pay later: the deposit is the customer's share, not the order's payment. The partner's settlement pays the order.
  const deposit = await db.financingApplication.findUnique({ where: { depositPaymentRef: paymentRef } });
  if (deposit) {
    if (status === "booked") await db.orderEvent.create({ data: { orderId: pay.orderId, state: "AWAITING_PAYMENT", note: `Deposit${receipt ? ` (M-Pesa ${maskReceipt(receipt)})` : ""} received; waiting for ${deposit.partnerName} to pay Deed`, occurredAt: new Date() } });
    return;
  }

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
    await sendPaymentConfirmation(order);
  }
  if (status === "expired") await expireOrder(pay.orderId);
}

/**
 * "Payment received": one SMS to the number on the order, and the same words by
 * email when the customer gave one. Order and payment messages can't be switched
 * off (lib/messages.ts). A guest has no account to look in, so their link carries
 * the order's key; an account holder's link opens the order after sign-in.
 */
async function sendPaymentConfirmation(order: Order) {
  const items = await db.orderItem.findMany({ where: { orderId: order.id }, select: { name: true, quantity: true, lineTotal: true, warrantyMonths: true }, orderBy: { id: "asc" } });
  const link = order.guestCheckout ? guestOrderLink(order.number, order.id) : absoluteUrl(`/orders/${order.number}`);
  const kes = `KES ${order.total.toLocaleString("en-KE")}`;
  const what = items.length === 1 ? items[0]!.name.split(" — ")[0] : `${items.reduce((n, i) => n + i.quantity, 0)} items`;
  await sendSms(order.contactPhone, `Deed: payment received for order ${order.number} (${what}), ${kes}. Track it and see your ${order.fulfilment === "DELIVERY" ? "delivery" : "collection pass"}: ${link}`).catch((err) => console.error("[orders] confirmation SMS failed", err));
  if (!order.contactEmail) return;
  // The customer's written copy of the agreement (Consumer Protection Act, s.32): what, how much, from whom and on what terms.
  const from = await seller();
  const money = (n: number) => `KES ${n.toLocaleString("en-KE")}`;
  const lines = [
    ...items.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.name}: ${money(i.lineTotal)}${i.warrantyMonths ? ` (warranty ${i.warrantyMonths} ${i.warrantyMonths === 1 ? "month" : "months"})` : ""}`),
    ...(order.deliveryFee ? [`Delivery: ${money(order.deliveryFee)}`] : []),
    order.vatAmount ? `VAT (16%): ${money(order.vatAmount)}` : "Prices exclude VAT",
    `Total paid: ${kes}`,
  ].join("\n");
  await sendEmailQuietly({
    to: order.contactEmail,
    subject: `Payment received · order ${order.number}`,
    text: `Hi ${order.contactName.split(" ")[0]},\n\nThank you. We've received ${kes} for order ${order.number}.\n\n${lines}\n\n${order.fulfilment === "DELIVERY" ? "We'll text you when it's on its way." : "We'll text you a collection code when it's ready."} We'll send your KRA eTIMS tax invoice separately.\n\nSee your order: ${link}\n\nReturns: renewed laptops within ${shopRules().renewedReturnDays} days for any reason; new sealed items within ${shopRules().newReturnDays} days, unopened. Items that are faulty or not as described are always covered.\nTerms of sale: ${absoluteUrl("/terms")}\n\nSold by ${from.name}${from.registration ? ` (company no. ${from.registration})` : ""}\n${from.address}\n${from.phone} · ${from.email}`,
  });
}

async function expireOrder(orderId: string) {
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o || o.state !== "AWAITING_PAYMENT") return;
  // Confirm-then-pay: a missed prompt doesn't end the order while the confirmed price still holds (A2.8).
  if (o.priceValidUntil && o.priceValidUntil.getTime() > Date.now()) return;
  await db.order.update({ where: { id: orderId }, data: { state: "PAYMENT_EXPIRED" } });
  await db.orderEvent.create({ data: { orderId, state: "PAYMENT_EXPIRED", note: "The hold ended without payment; items were released", occurredAt: new Date() } });
}

export async function clearPurchasedFromCart(customerId: string, orderId: string) {
  const items = await db.orderItem.findMany({ where: { orderId }, select: { erpProductId: true } });
  // The customer's carts, and the one the order came from (a guest's cart has no customer).
  const order = await db.order.findUnique({ where: { id: orderId }, select: { cartId: true } });
  const carts = await db.cart.findMany({ where: { OR: [{ customerId, mergedIntoId: null }, ...(order?.cartId ? [{ id: order.cartId }] : [])] }, select: { id: true } });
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

/**
 * The units the ERP delivered for an order, saved on the lines that had none, so the
 * warranty page can link each to its certificate. Safe to apply again: a line keeps the unit it has.
 */
export async function applyOrderUnits(erpOrderId: string, units: ErpOrderUnit[]): Promise<boolean> {
  const order = await db.order.findUnique({ where: { erpSaleOrderId: erpOrderId }, include: { items: { orderBy: { id: "asc" } } } });
  if (!order) return false;
  const changes = assignOrderUnits(order.items, units);
  if (changes.length) await db.$transaction(changes.map((c) => db.orderItem.update({ where: { id: c.id }, data: { erpUnitId: c.erpUnitId, ...(c.serialMasked ? { serialMasked: c.serialMasked } : {}) } })));
  return true;
}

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
        // A collected order's code is spent; on a live site the ERP's webhook is what says so.
        ...(state === "COLLECTED" ? { collectionCode: null } : e.collectionCode ? { collectionCode: e.collectionCode } : {}),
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
