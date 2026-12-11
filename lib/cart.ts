import "server-only";

import type { SellingMode } from "@prisma/client";
import { cookies } from "next/headers";

import { activeCampaign, availability, currentPrice, maxOrderable, priceForQuantity, productHref, readyInDays } from "./catalog";
import { getProduct } from "./erp/client";
import type { Product } from "./erp/types";
import { getSession } from "./auth/session";
import { hashToken, newToken } from "./auth/tokens";
import { db } from "./db";

/**
 * Carts (§12). Guest carts live by cookie and merge on sign-in. A cart keeps
 * the price the customer saw, but stock is not held in the cart and the price
 * is calculated again by the ERP at checkout (A2.2).
 */

export const CART_COOKIE = "deed_cart";
export const MAX_QTY = 10;

const MODE: Record<Product["mode"], SellingMode> = {
  deed_renewed: "DEED_RENEWED",
  new_stocked: "NEW_STOCKED",
  new_vendor: "NEW_VENDOR",
  vendor_refurbished: "VENDOR_REFURBISHED",
};

async function findCart(create: boolean) {
  const session = await getSession();
  if (session) {
    const cart = await db.cart.findFirst({ where: { customerId: session.customerId, mergedIntoId: null }, orderBy: { updatedAt: "desc" } });
    if (cart || !create) return cart;
    return db.cart.create({ data: { customerId: session.customerId } });
  }
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  if (token) {
    const cart = await db.cart.findUnique({ where: { guestToken: hashToken(token) } });
    if (cart && !cart.mergedIntoId) return cart;
  }
  if (!create) return null;
  const fresh = newToken();
  jar.set(CART_COOKIE, fresh, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 86_400 });
  return db.cart.create({ data: { guestToken: hashToken(fresh) } });
}

export type AddResult = { ok: true; count: number } | { ok: false; message: string };

/** Validates the choice against the ERP catalogue: incompatible options are never accepted. */
export async function addToCart(input: { productId: string; upgradeOptionIds?: string[]; quantity?: number }): Promise<AddResult> {
  const product = await getProduct(input.productId);
  if (!product) return { ok: false, message: "That item is no longer on the store." };
  const avail = availability(product);
  if (!avail.orderable) return { ok: false, message: "That item is no longer available." };

  const valid = new Set(product.unit?.upgrades.flatMap((g) => g.options.filter((o) => !o.included).map((o) => o.id)) ?? []);
  const upgrades = (input.upgradeOptionIds ?? []).filter((x) => valid.has(x));
  // One option per group.
  const perGroup = product.unit?.upgrades.map((g) => g.options.filter((o) => upgrades.includes(o.id)).length) ?? [];
  if (perGroup.some((n) => n > 1)) return { ok: false, message: "Choose one option per upgrade." };

  const extra = product.unit?.upgrades.flatMap((g) => g.options).filter((o) => upgrades.includes(o.id)).reduce((n, o) => n + o.priceDelta, 0) ?? 0;
  const priceSeen = currentPrice(product) + extra;
  const cart = (await findCart(true))!;
  const unitId = product.unit?.unitId ?? null;
  const existing = await db.cartItem.findFirst({ where: { cartId: cart.id, erpProductId: product.id, erpUnitId: unitId } });

  if (product.unit) {
    // One serial for one customer: a renewed unit is always quantity 1.
    if (existing) await db.cartItem.update({ where: { id: existing.id }, data: { upgradeOptionIds: upgrades, priceSeen } });
    else await db.cartItem.create({ data: { cartId: cart.id, erpProductId: product.id, erpUnitId: unitId, upgradeOptionIds: upgrades, sellingMode: MODE[product.mode], quantity: 1, priceSeen } });
  } else {
    // Deed's stock first, then what can be ordered in.
    const want = Math.min(MAX_QTY, maxOrderable(product), (existing?.quantity ?? 0) + Math.max(1, input.quantity ?? 1));
    if (existing) await db.cartItem.update({ where: { id: existing.id }, data: { quantity: want, priceSeen } });
    else await db.cartItem.create({ data: { cartId: cart.id, erpProductId: product.id, upgradeOptionIds: [], sellingMode: MODE[product.mode], quantity: want, priceSeen } });
  }
  await db.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
  return { ok: true, count: await cartCount() };
}

export async function setQuantity(itemId: string, quantity: number) {
  const cart = await findCart(false);
  if (!cart) return;
  const item = await db.cartItem.findFirst({ where: { id: itemId, cartId: cart.id } });
  if (!item) return;
  if (quantity <= 0) {
    await db.cartItem.delete({ where: { id: item.id } });
    return;
  }
  if (item.erpUnitId) return;
  const product = await getProduct(item.erpProductId);
  const max = Math.min(MAX_QTY, product ? maxOrderable(product) : MAX_QTY);
  await db.cartItem.update({ where: { id: item.id }, data: { quantity: Math.min(max, quantity) } });
}

export async function removeItem(itemId: string) {
  await setQuantity(itemId, 0);
}

export async function cartCount(): Promise<number> {
  const cart = await findCart(false);
  if (!cart) return 0;
  const r = await db.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { quantity: true } });
  return r._sum.quantity ?? 0;
}

/** Called right after sign-in: move the guest cart into the customer's cart. */
export async function mergeGuestCart(customerId: string) {
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  if (!token) return;
  const guest = await db.cart.findUnique({ where: { guestToken: hashToken(token) }, include: { items: true } });
  jar.delete(CART_COOKIE);
  if (!guest || guest.mergedIntoId || !guest.items.length) return;
  const target =
    (await db.cart.findFirst({ where: { customerId, mergedIntoId: null }, orderBy: { updatedAt: "desc" }, include: { items: true } })) ??
    (await db.cart.create({ data: { customerId }, include: { items: true } }));
  for (const item of guest.items) {
    const dup = target.items.find((t) => t.erpProductId === item.erpProductId && t.erpUnitId === item.erpUnitId);
    if (dup) {
      if (!item.erpUnitId) await db.cartItem.update({ where: { id: dup.id }, data: { quantity: Math.min(MAX_QTY, dup.quantity + item.quantity) } });
      continue;
    }
    await db.cartItem.update({ where: { id: item.id }, data: { cartId: target.id } });
  }
  await db.cart.update({ where: { id: guest.id }, data: { mergedIntoId: target.id } });
}

// ---------------------------------------------------------------- view

export interface CartLine {
  itemId: string;
  product: Product;
  href: string;
  quantity: number;
  /** Workshop upgrades (parts) chosen on a renewed unit. */
  upgrades: { group: string; label: string; priceDelta: number }[];
  /** Deed Care+ plan chosen with the unit, if any (no workshop job). */
  care?: { id: string; label: string; months: number; priceDelta: number };
  upgradeOptionIds: string[];
  unitPrice: number;
  referencePrice?: number;
  campaignName?: string;
  lineTotal: number;
  /** Set when the price moved since the customer added it. */
  priceSeen: number;
  available: boolean;
  maxQuantity: number;
  /** Some of this line is ordered in: ready in these working days. */
  readyIn?: { min: number; max: number } | null;
}

export interface CartView {
  cartId: string | null;
  lines: CartLine[];
  /** Lines whose product left the store. */
  removed: number;
  itemCount: number;
  subtotalBeforeDeals: number;
  savings: { campaignName: string; amount: number }[];
  total: number;
  readyLabel: string;
  /** Something is ordered in: "2–3" (working days until all of it is ready). */
  readyIn: string | null;
}

export async function loadCart(): Promise<CartView> {
  const cart = await findCart(false);
  const empty: CartView = { cartId: null, lines: [], removed: 0, itemCount: 0, subtotalBeforeDeals: 0, savings: [], total: 0, readyLabel: "", readyIn: null };
  if (!cart) return empty;
  const items = await db.cartItem.findMany({ where: { cartId: cart.id }, orderBy: { createdAt: "asc" } });
  const lines: CartLine[] = [];
  let removed = 0;
  for (const item of items) {
    const product = await getProduct(item.erpProductId);
    if (!product) {
      removed += 1;
      continue;
    }
    const options = product.unit?.upgrades.flatMap((g) => g.options.map((o) => ({ ...o, group: g.label, kind: g.kind }))) ?? [];
    const picked = options.filter((o) => item.upgradeOptionIds.includes(o.id));
    const upgrades = picked.filter((o) => o.kind !== "care").map((o) => ({ group: o.group, label: o.label, priceDelta: o.priceDelta }));
    const carePick = picked.find((o) => o.kind === "care");
    const care = carePick ? { id: carePick.id, label: carePick.label, months: carePick.months ?? product.warranty.months, priceDelta: carePick.priceDelta } : undefined;
    const extra = picked.reduce((n, o) => n + o.priceDelta, 0);
    const campaign = activeCampaign(product);
    const unitPrice = currentPrice(product) + extra;
    const qty = product.unit ? 1 : Math.min(item.quantity, Math.max(1, maxOrderable(product)));
    // Deed's stock at its price, anything ordered in at the ordered-in price (the ERP holds it the same way).
    const lineTotal = product.unit ? unitPrice : priceForQuantity(product, qty);
    lines.push({
      itemId: item.id,
      product,
      href: productHref(product),
      quantity: qty,
      upgrades,
      care,
      upgradeOptionIds: options.filter((o) => item.upgradeOptionIds.includes(o.id)).map((o) => o.id),
      unitPrice,
      referencePrice: campaign ? campaign.referencePrice + extra : undefined,
      campaignName: campaign?.campaignName,
      lineTotal,
      priceSeen: item.priceSeen,
      available: availability(product).orderable,
      maxQuantity: product.unit ? 1 : Math.min(MAX_QTY, maxOrderable(product)),
      readyIn: product.unit ? null : readyInDays(product, qty),
    });
  }
  const live = lines.filter((l) => l.available);
  const savingsMap = new Map<string, number>();
  for (const l of live) if (l.referencePrice && l.campaignName) savingsMap.set(l.campaignName, (savingsMap.get(l.campaignName) ?? 0) + (l.referencePrice - l.unitPrice) * l.quantity);
  const total = live.reduce((n, l) => n + l.lineTotal, 0);
  const savings = [...savingsMap.entries()].map(([campaignName, amount]) => ({ campaignName, amount }));
  const upgraded = live.some((l) => l.upgrades.length);
  const readyMax = Math.max(0, ...live.map((l) => l.readyIn?.max ?? 0));
  const readyMin = Math.max(0, ...live.map((l) => l.readyIn?.min ?? 0));
  return {
    cartId: cart.id,
    lines,
    removed,
    itemCount: live.reduce((n, l) => n + l.quantity, 0),
    subtotalBeforeDeals: total + savings.reduce((n, s) => n + s.amount, 0),
    savings,
    total,
    readyIn: readyMax ? (readyMin === readyMax ? `${readyMax}` : `${readyMin}–${readyMax}`) : null,
    readyLabel: readyMax ? `Ready in ${readyMin === readyMax ? readyMax : `${readyMin}–${readyMax}`} working days` : upgraded ? "Ready tomorrow · after the upgrade" : "Collect today",
  };
}
