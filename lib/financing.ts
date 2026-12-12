import "server-only";

import type { OrderState } from "@prisma/client";

import { db } from "./db";
import { ErpCommerceError } from "./erp/commerce";
import { type FinancingState, type FinancingStatus, getFinancing } from "./erp/financing";
import { clearPurchasedFromCart, refreshPayment, sendPrompt } from "./orders";
import { absoluteUrl } from "./site";
import { sendSms } from "./sms";

/**
 * Pay later (A3.8): the customer's side of an application with a licensed
 * financing partner. Deed doesn't lend and shows no credit terms of its own:
 * what's shown is the partner's name and the deposit and term the partner set.
 * The goods are released only when the partner's settlement reaches the ERP.
 */

const ORDER_STATE: Partial<Record<FinancingState, OrderState>> = { settled: "PAID", declined: "DECLINED", cancelled: "CANCELLED", expired: "PAYMENT_EXPIRED" };

function note(state: FinancingState, partner: string): string | null {
  switch (state) {
    case "approved":
      return `Approved by ${partner}`;
    case "declined":
      return `${partner} declined the application. Nothing was charged and the items were released`;
    case "settled":
      return `${partner} paid Deed; we're preparing your order`;
    case "cancelled":
      return "The pay-later application was cancelled; the items were released";
    case "expired":
      return "The pay-later application ran out of time; the items were released";
    default:
      return null;
  }
}

function sms(state: FinancingState, partner: string, number: string): string | null {
  const link = absoluteUrl(`/account/financing?order=${number}`);
  switch (state) {
    case "approved":
      return `Deed: ${partner} approved pay later for order ${number}. Pay your deposit by M-Pesa at ${link}`;
    case "declined":
      return `Deed: ${partner} didn't approve pay later for order ${number}. Nothing was charged. You can still buy it by M-Pesa or card.`;
    case "settled":
      return `Deed: ${partner} has paid for order ${number}. We're preparing it and will text you when it's ready.`;
    default:
      return null;
  }
}

/**
 * financing.status_changed (from the webhook, or when the customer opens the
 * page). Each state is applied once: it becomes an order event keyed to the
 * application and state.
 */
export async function applyFinancingState(erpApplicationId: string, state: FinancingState, at = new Date()): Promise<boolean> {
  const app = await db.financingApplication.findUnique({ where: { erpApplicationId }, include: { order: { include: { customer: true } } } });
  if (!app) return false;
  const text = note(state, app.partnerName);
  if (!text) return true;
  const eventId = `fin:${erpApplicationId}:${state}`;
  if (await db.orderEvent.findUnique({ where: { erpEventId: eventId } })) return true;
  const orderState = ORDER_STATE[state];
  // Only an order still waiting on the partner moves; a settled order never goes back.
  const moves = orderState && app.order.state === "AWAITING_PAYMENT";
  await db.$transaction([
    ...(moves ? [db.order.update({ where: { id: app.orderId }, data: { state: orderState, ...(orderState === "PAID" ? { paidAt: at } : {}) } })] : []),
    db.orderEvent.create({ data: { orderId: app.orderId, state: moves ? orderState : app.order.state, note: text, erpEventId: eventId, occurredAt: at } }),
  ]);
  if (moves && orderState === "PAID") await clearPurchasedFromCart(app.customerId, app.orderId);
  const message = sms(state, app.partnerName, app.order.number);
  // A customer without a phone on the account is texted on the order's contact number.
  if (message) await sendSms(app.order.customer.phone ?? app.order.contactPhone, message).catch((err) => console.error("[financing] SMS failed", err));
  return true;
}

export interface FinancingView {
  id: string;
  orderNumber: string;
  orderState: OrderState;
  item: string;
  total: number;
  partnerName: string;
  status: FinancingStatus | null;
  depositWaiting: boolean;
  createdAt: Date;
}

/** The customer's applications, newest first, each brought up to date with the ERP. */
export async function myFinancing(customerId: string, since: { createdAt?: { gte: Date } } = {}): Promise<FinancingView[]> {
  const apps = await db.financingApplication.findMany({
    where: { customerId, ...since },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { order: { include: { items: { take: 2 }, payments: { orderBy: { createdAt: "desc" } } } } },
  });
  return Promise.all(
    apps.map(async (a) => {
      // A deposit prompt waiting on the customer's phone: ask the ERP how it went.
      if (a.order.payments.some((p) => p.status === "PENDING" && p.erpPaymentRef === a.depositPaymentRef)) await refreshPayment(a.order);
      let status: FinancingStatus | null = null;
      try {
        status = await getFinancing(a.erpApplicationId);
      } catch (err) {
        if (!(err instanceof ErpCommerceError)) throw err;
        console.warn("[financing] status check failed", err.message);
      }
      if (status) for (const h of status.history) await applyFinancingState(a.erpApplicationId, h.state, new Date(h.at));
      const order = await db.order.findUniqueOrThrow({ where: { id: a.orderId }, include: { items: { take: 2 }, payments: { where: { erpPaymentRef: a.depositPaymentRef ?? "-" } } } });
      const first = order.items[0];
      return {
        id: a.id,
        orderNumber: order.number,
        orderState: order.state,
        item: first ? `${first.name.split(" — ")[0]}${order.items.length > 1 ? " + more" : ""}` : order.number,
        total: order.total,
        partnerName: a.partnerName,
        status,
        depositWaiting: order.payments.some((p) => p.status === "PENDING"),
        createdAt: a.createdAt,
      };
    }),
  );
}

/** "Pay deposit": an M-Pesa prompt for the deposit the partner set, to the customer's number. */
export async function payDeposit(customerId: string, applicationId: string, phone: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const app = await db.financingApplication.findFirst({ where: { id: applicationId, customerId }, include: { order: true } });
  if (!app || !app.order.erpSaleOrderId) return { ok: false, message: "We can't find that application on your account." };
  if (app.order.state !== "AWAITING_PAYMENT") return { ok: false, message: "This order isn't waiting for a deposit." };
  const status = await getFinancing(app.erpApplicationId).catch(() => null);
  if (!status || status.state !== "approved" || !status.depositAmount) return { ok: false, message: "The deposit can be paid once the partner has approved the application." };
  try {
    const ref = await sendPrompt(app.orderId, app.order.erpSaleOrderId, app.order.number, phone, status.depositAmount, false);
    await db.financingApplication.update({ where: { id: app.id }, data: { depositPaymentRef: ref } });
    return { ok: true };
  } catch (err) {
    if (!(err instanceof ErpCommerceError)) throw err;
    console.error("[financing] deposit prompt failed", err);
    return { ok: false, message: "We can't send the M-Pesa prompt right now. Try again in a minute." };
  }
}
