import "server-only";

import type { Prisma } from "@prisma/client";

import { ownedItems } from "./account";
import { availability, currentPrice } from "./catalog";
import { db } from "./db";
import { getProduct, getProducts } from "./erp/client";
import { createExchange, type ExchangeState, getExchange, isExchangeState } from "./erp/exchanges";
import type { Product } from "./erp/types";
import { daysFor } from "./shop-rules";
import { loadStoreProfile } from "./store-profile";

/**
 * Exchange a device (A3.12): within the days set in the ERP (lib/shop-rules.ts) of receiving it, unmarked, for
 * another item from the same department. The customer is credited what they
 * paid; the difference is shown before the request and settled at collection
 * (or kept as credit if the new item costs less). The ERP decides.
 */

const NOT_DEVICES = new Set(["software"]);
const CONSUMABLE_CATEGORIES = new Set(["toner-and-ink"]);
const OPEN = ["requested", "approved"];

function isDevice(p: Product | null, sellingMode: string) {
  if (!p) return sellingMode === "DEED_RENEWED";
  return !NOT_DEVICES.has(p.departmentSlug) && !CONSUMABLE_CATEGORIES.has(p.categorySlug);
}

export type ExchangeEligibility = { eligible: true; until: Date } | { eligible: false; why: string };

export function exchangeWindow(handedOverAt: Date | null, now = new Date(), placedAt: Date | null = handedOverAt): ExchangeEligibility {
  if (!handedOverAt) return { eligible: false, why: "You can exchange it once you have it." };
  const days = daysFor("exchangeDays", placedAt);
  const until = new Date(handedOverAt.getTime() + days * 86_400_000);
  if (now > until) return { eligible: false, why: `Exchanges are within ${days} days of receiving it. For a fault, use your warranty.` };
  return { eligible: true, until };
}

/** Devices on the account with their exchange eligibility. */
export async function exchangeableDevices(orderWhere: Prisma.OrderWhereInput) {
  await loadStoreProfile();
  const owned = await ownedItems(orderWhere);
  const lineIds = owned.map((o) => o.item.id);
  const [openReturns, openExchanges] = await Promise.all([
    db.returnLine.findMany({ where: { orderItemId: { in: lineIds }, returnRequest: { state: { notIn: ["DECLINED", "CLOSED"] } } }, select: { orderItemId: true } }),
    db.exchangeRequest.findMany({ where: { orderItemId: { in: lineIds }, state: { in: [...OPEN, "completed"] } }, select: { orderItemId: true } }),
  ]);
  const busy = new Set([...openReturns.map((r) => r.orderItemId), ...openExchanges.map((x) => x.orderItemId)]);
  const out = [];
  for (const o of owned) {
    const product = await getProduct(o.item.erpProductId).catch(() => null);
    if (!isDevice(product, o.item.sellingMode)) continue;
    let eligibility = exchangeWindow(o.handedOverAt, new Date(), o.order.createdAt);
    if (o.item.refundedQuantity >= o.item.quantity) eligibility = { eligible: false, why: "This item was returned." };
    else if (busy.has(o.item.id)) eligibility = { eligible: false, why: "There's already a return or exchange for this item." };
    out.push({ ...o, product, eligibility });
  }
  return out;
}

/** What it can be swapped for: in-stock items from the same department, not partner-sourced. */
export async function exchangeOptions(old: Product | null, oldProductId: string, now = Date.now()) {
  const all = await getProducts();
  const dept = old?.departmentSlug ?? "laptops";
  return all
    .filter((p) => p.id !== oldProductId && p.departmentSlug === dept && (p.mode === "deed_renewed" || p.mode === "new_stocked") && availability(p).orderable && !p.vendorOption)
    .map((p) => ({
      id: p.id,
      name: p.unit ? `${p.name.split(" — ")[0]} · Grade ${p.unit.passport.grade}` : p.name,
      specs: p.unit ? (p.name.split(" — ")[1] ?? "") : p.keySpecs.join(" · "),
      price: currentPrice(p, now),
      warrantyMonths: p.warranty.months,
      warrantyBy: p.warranty.provider,
      unitId: p.unit?.unitId,
    }))
    .sort((a, b) => a.price - b.price);
}

export type ExchangeResult = { ok: true; id: string } | { ok: false; error: string };

export async function requestExchange(customerId: string, orderWhere: Prisma.OrderWhereInput, orderItemId: string, newProductId: string, confirmedUnmarked: boolean): Promise<ExchangeResult> {
  if (!confirmedUnmarked) return { ok: false, error: "Confirm it's unmarked and complete, with its charger and box." };
  const device = (await exchangeableDevices(orderWhere)).find((d) => d.item.id === orderItemId);
  if (!device) return { ok: false, error: "We can't find that device on your account." };
  if (!device.eligibility.eligible) return { ok: false, error: device.eligibility.why };
  if (!device.order.erpSaleOrderId) return { ok: false, error: "This order isn't linked to our system yet. Visit the shop and we'll exchange it there." };
  const option = (await exchangeOptions(device.product, device.item.erpProductId)).find((o) => o.id === newProductId);
  if (!option) return { ok: false, error: "That item isn't available for an exchange any more. Choose another." };

  const credit = device.item.unitPrice;
  const difference = option.price - credit;
  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  // The ERP keys exchanges to the customer's phone; the order's contact number stands in without one.
  const customerPhone = customer.phone ?? device.order.contactPhone;
  const x = await createExchange({
    saleOrderId: device.order.erpSaleOrderId,
    storeOrderNumber: device.order.number,
    customerPhone,
    returnLine: { productId: device.item.erpProductId, unitId: device.item.erpUnitId ?? undefined, serialMasked: device.item.serialMasked ?? undefined, name: device.item.name, unitPrice: credit },
    newLine: { productId: option.id, unitId: option.unitId, name: option.name, unitPrice: option.price },
    difference,
  });
  const row = await db.exchangeRequest.create({
    data: {
      number: x.number,
      erpExchangeId: x.exchangeId,
      customerId,
      orderId: device.order.id,
      orderItemId: device.item.id,
      oldName: device.item.name,
      credit,
      newProductId: option.id,
      newUnitId: option.unitId,
      newName: option.name,
      newPrice: option.price,
      newWarrantyMonths: option.warrantyMonths,
      newWarrantyBy: option.warrantyBy,
      difference,
      state: x.state,
    },
  });
  return { ok: true, id: row.id };
}

/** States mirror the ERP: read it on view, and apply exchange.status_changed events. */
export async function applyExchangeState(erpExchangeId: string, state: ExchangeState, note?: string) {
  const x = await db.exchangeRequest.findUnique({ where: { erpExchangeId } });
  if (!x) return false;
  if (x.state !== state || (note && note !== x.note)) await db.exchangeRequest.update({ where: { id: x.id }, data: { state, note: note ?? null } });
  return true;
}

export async function refreshExchange(id: string) {
  const x = await db.exchangeRequest.findUnique({ where: { id } });
  if (!x || !OPEN.includes(x.state)) return x;
  const live = await getExchange(x.erpExchangeId).catch(() => null);
  if (live && isExchangeState(live.state)) await applyExchangeState(x.erpExchangeId, live.state, live.note);
  return db.exchangeRequest.findUnique({ where: { id } });
}
