import "server-only";

import { randomUUID } from "node:crypto";

import type { Prisma } from "@prisma/client";

import { productHref } from "./catalog";
import { db } from "./db";
import { getLocations, getProduct } from "./erp/client";
import { createErpOrder, ErpCommerceError, requestMpesaPayment } from "./erp/commerce";
import { type CheckoutErrors, DELIVERY_FEE, validateCheckout } from "./orders";
import { normaliseKenyanPhone } from "./phone";
import { fullName } from "./format";

/**
 * Confirm-then-pay for partner items (§3, A2.8). Nothing is charged until Deed
 * confirms the vendor has the item at the price; the confirmed price holds
 * only until the payment request expires. A held vendor offer is never
 * orderable (§4), and the ERP checks the price covers the latest accepted cost
 * again at payment.
 */

export interface ReserveInput {
  productId: string;
  quantity: number;
  fulfilment: "collect" | "delivery";
  locationId?: string;
  address?: { recipient: string; phone: string; county: string; town: string; street: string; landmark?: string };
}

export type ReserveResult = { ok: true; orderNumber: string } | { ok: false; errors: CheckoutErrors };

async function orderNumber(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const n = `DC-${Math.floor(10000 + Math.random() * 89999)}`;
    if (!(await db.order.findUnique({ where: { number: n }, select: { id: true } }))) return n;
  }
  return `DC-${Date.now().toString().slice(-7)}`;
}

export async function reserveVendorItem(customerId: string, input: ReserveInput): Promise<ReserveResult> {
  const product = await getProduct(input.productId);
  const v = product?.vendorOption;
  if (!product || !v) return { ok: false, errors: { form: "This item isn't available from a partner." } };
  // §4: a held offer never sets a price, so it can't be ordered.
  if (!v.orderable) return { ok: false, errors: { form: "This item is unavailable to order right now. We'll show it again when our partner's price is approved." } };

  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  if (!customer.phone) return { ok: false, errors: { form: "Add a phone number to your account first." } };
  const errors = validateCheckout({ fulfilment: input.fulfilment, locationId: input.locationId, address: input.address, receipt: "personal", mpesaPhone: customer.phone, expectedTotal: 0 });
  if (Object.keys(errors).length) return { ok: false, errors };
  const location = input.fulfilment === "collect" ? (await getLocations()).find((l) => l.id === input.locationId) : undefined;
  if (input.fulfilment === "collect" && !location) return { ok: false, errors: { locationId: "Choose where you'll collect." } };

  const quantity = Math.max(1, Math.min(10, Math.floor(input.quantity)));
  const deliveryFee = input.fulfilment === "delivery" ? DELIVERY_FEE : 0;
  const subtotal = v.price * quantity;
  const number = await orderNumber();
  const idempotencyKey = randomUUID();
  const name = fullName(customer) || "Deed customer";

  const order = await db.order.create({
    data: {
      number,
      customerId,
      state: "AWAITING_VENDOR_CONFIRMATION",
      fulfilment: input.fulfilment === "collect" ? "COLLECT" : "DELIVERY",
      collectionPointId: location?.id,
      deliveryAddress: input.address ? (input.address as unknown as Prisma.InputJsonValue) : undefined,
      contactName: name,
      contactPhone: customer.phone,
      contactEmail: customer.email,
      subtotal,
      deliveryFee,
      total: subtotal + deliveryFee,
      idempotencyKey,
      items: {
        create: [
          {
            erpProductId: product.id,
            sellingMode: product.mode === "vendor_refurbished" ? "VENDOR_REFURBISHED" : "NEW_VENDOR",
            name: product.name,
            productPath: productHref(product),
            imageUrl: product.images[0]?.url,
            keySpecs: product.keySpecs.join(" · "),
            upgradeOptionIds: [],
            quantity,
            unitPrice: v.price,
            lineTotal: subtotal,
            warrantyMonths: v.warranty.months,
            warrantyProvider: v.warranty.provider,
          },
        ],
      },
      events: { create: { state: "AWAITING_VENDOR_CONFIRMATION", note: "Reserved. We're checking with our partner.", occurredAt: new Date() } },
    },
  });

  try {
    const { erpOrderId } = await createErpOrder({
      idempotencyKey,
      confirmThenPay: true,
      storeOrderNumber: number,
      customer: { phone: customer.phone, name, email: customer.email ?? undefined },
      fulfilment:
        input.fulfilment === "collect"
          ? { type: "collect", locationId: location!.id }
          : { type: "delivery", address: { ...input.address!, phone: normaliseKenyanPhone(input.address!.phone)! }, fee: deliveryFee },
      lines: [{ productId: product.id, quantity, unitPrice: v.price }],
      total: subtotal + deliveryFee,
    });
    await db.order.update({ where: { id: order.id }, data: { erpSaleOrderId: erpOrderId, syncStatus: "SYNCED" } });
  } catch (err) {
    console.error("[reserve] ERP order failed", err);
    await db.order.update({ where: { id: order.id }, data: { state: "CANCELLED", syncStatus: "FAILED", syncError: (err as Error).message.slice(0, 500) } });
    return { ok: false, errors: { form: "We can't reach our order system right now. Nothing was reserved or charged; try again shortly." } };
  }
  return { ok: true, orderNumber: number };
}

/** Pay a confirmed partner order: the M-Pesa prompt goes out through the ERP like any other order. */
export async function payConfirmedOrder(customerId: string, number: string, phoneInput?: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const order = await db.order.findFirst({ where: { number, customerId } });
  if (!order || order.state !== "AWAITING_PAYMENT" || !order.erpSaleOrderId) return { ok: false, message: "This order isn't waiting for payment." };
  if (!order.priceValidUntil || order.priceValidUntil.getTime() < Date.now()) return { ok: false, message: "The confirmed price has expired. Reserve again for a fresh price." };
  const phone = normaliseKenyanPhone(phoneInput ?? "") ?? order.contactPhone;
  try {
    const r = await requestMpesaPayment({ erpOrderId: order.erpSaleOrderId, orderNumber: number, phone, amount: order.total });
    const existing = await db.payment.findUnique({ where: { erpPaymentRef: r.paymentRef } });
    if (!existing) await db.payment.create({ data: { orderId: order.id, method: "MPESA_STK", phone, amount: order.total, erpPaymentRef: r.paymentRef, status: "PENDING" } });
    await db.order.update({ where: { id: order.id }, data: { holdExpiresAt: new Date(r.holdExpiresAt) } });
    return { ok: true };
  } catch (err) {
    if (err instanceof ErpCommerceError) return { ok: false, message: "We can't reach our order system right now. Nothing has been charged." };
    throw err;
  }
}
