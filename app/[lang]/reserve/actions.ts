"use server";

import { localize } from "@/lib/i18n/messages";

import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getProduct } from "@/lib/erp/client";
import { cancelErpOrder, mockConfirmVendor } from "@/lib/erp/commerce";
import { applyOrderEvent, type CheckoutErrors } from "@/lib/orders";
import { payConfirmedOrder, reserveVendorItem } from "@/lib/vendor-orders";

export interface ReserveState {
  errors: CheckoutErrors;
}

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

async function reserveActionInner(_prev: ReserveState, form: FormData): Promise<ReserveState> {
  const session = await getSession();
  const productId = str(form, "productId");
  if (!session) {
    const p = await getProduct(productId);
    redirect(`/sign-in?next=${encodeURIComponent(p ? `/reserve/${p.slug}` : "/")}`);
  }
  const fulfilment = str(form, "fulfilment") === "delivery" ? "delivery" : "collect";
  const r = await reserveVendorItem(session.customerId, {
    productId,
    quantity: Number(form.get("quantity") ?? 1) || 1,
    fulfilment,
    locationId: str(form, "locationId") || undefined,
    address:
      fulfilment === "delivery"
        ? { recipient: str(form, "recipient", 120), phone: str(form, "addressPhone", 30), county: str(form, "county", 60), town: str(form, "town", 80), street: str(form, "street", 160), landmark: str(form, "landmark", 160) || undefined }
        : undefined,
  });
  if (!r.ok) return { errors: r.errors };
  redirect(`/orders/${r.orderNumber}/pay`);
}

async function payConfirmedActionInner(number: string): Promise<{ message?: string }> {
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=/orders/${number}/pay`);
  const r = await payConfirmedOrder(session.customerId, number);
  if (!r.ok) return { message: r.message };
  redirect(`/checkout/status/${number}`);
}

export async function cancelReservationAction(number: string): Promise<void> {
  const session = await getSession();
  if (!session) return;
  const order = await db.order.findFirst({ where: { number, customerId: session.customerId } });
  if (!order || !["AWAITING_VENDOR_CONFIRMATION", "AWAITING_PAYMENT", "UNAVAILABLE"].includes(order.state) || order.paidAt) return;
  if (order.erpSaleOrderId) await cancelErpOrder(order.erpSaleOrderId).catch(() => {});
  await db.order.update({ where: { id: order.id }, data: { state: "CANCELLED" } });
  await db.orderEvent.create({ data: { orderId: order.id, state: "CANCELLED", note: "Reservation cancelled. Nothing was charged.", occurredAt: new Date() } });
  redirect("/account/orders");
}

/** Test sites only: play the partner's answer. */
export async function mockVendorAction(number: string, outcome: "available" | "unavailable"): Promise<void> {
  const session = await getSession();
  if (!session) return;
  const order = await db.order.findFirst({ where: { number, customerId: session.customerId } });
  if (!order?.erpSaleOrderId) return;
  const e = mockConfirmVendor(order.erpSaleOrderId, outcome);
  if (e) await applyOrderEvent(order.erpSaleOrderId, e);
}

export async function reserveAction(...args: Parameters<typeof reserveActionInner>) {
  return localize(await reserveActionInner(...args));
}

export async function payConfirmedAction(...args: Parameters<typeof payConfirmedActionInner>) {
  return localize(await payConfirmedActionInner(...args));
}
