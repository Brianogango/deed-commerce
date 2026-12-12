import "server-only";

import { availability, currentPrice, modelKey, productHref } from "./catalog";
import { db } from "./db";
import { getProduct, getProducts } from "./erp/client";
import { wants } from "./messages";
import { absoluteUrl } from "./site";
import { sendSms } from "./sms";

/**
 * Saved items and price alerts (A3.11, Phase 4). A customer saves a product
 * and can ask to be told when its price falls to or below an amount; one
 * drop sends one SMS, and only if they still want price alerts by SMS.
 */

export const MAX_SAVED = 100;

export async function isSaved(customerId: string, productId: string) {
  return Boolean(await db.wishlistItem.findUnique({ where: { customerId_erpProductId: { customerId, erpProductId: productId } } }));
}

export async function toggleSaved(customerId: string, productId: string): Promise<{ saved: boolean } | { error: string }> {
  const existing = await db.wishlistItem.findUnique({ where: { customerId_erpProductId: { customerId, erpProductId: productId } } });
  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
    return { saved: false };
  }
  const p = await getProduct(productId);
  if (!p) return { error: "That item is no longer on the store." };
  if ((await db.wishlistItem.count({ where: { customerId } })) >= MAX_SAVED) return { error: `You can save up to ${MAX_SAVED} items.` };
  await db.wishlistItem.create({ data: { customerId, erpProductId: productId, savedPrice: currentPrice(p) } });
  return { saved: true };
}

/** Items a guest saved in the browser, moved to their account once they sign in. Unknown items are skipped. */
export async function addSavedItems(customerId: string, productIds: string[]): Promise<number> {
  let added = 0;
  const have = new Set((await db.wishlistItem.findMany({ where: { customerId }, select: { erpProductId: true } })).map((r) => r.erpProductId));
  for (const id of [...new Set(productIds)].slice(0, 50)) {
    if (have.has(id) || have.size >= MAX_SAVED) continue;
    const p = await getProduct(id).catch(() => null);
    if (!p) continue;
    await db.wishlistItem.create({ data: { customerId, erpProductId: id, savedPrice: currentPrice(p) } }).catch(() => null);
    have.add(id);
    added += 1;
  }
  return added;
}

export async function setAlert(customerId: string, productId: string, below: number | null): Promise<{ ok: true; note?: string } | { ok: false; error: string }> {
  const item = await db.wishlistItem.findUnique({ where: { customerId_erpProductId: { customerId, erpProductId: productId } } });
  if (!item) return { ok: false, error: "Save the item first." };
  if (below === null) {
    await db.wishlistItem.update({ where: { id: item.id }, data: { alertBelow: null, alertSentAt: null, alertSentPrice: null } });
    return { ok: true };
  }
  const p = await getProduct(productId);
  if (!p) return { ok: false, error: "That item is no longer on the store." };
  const now = currentPrice(p);
  const amount = Math.round(below);
  if (!Number.isFinite(amount) || amount < 100) return { ok: false, error: "Enter an amount in KES." };
  if (amount >= now) return { ok: false, error: `It's already KES ${now.toLocaleString("en-KE")}. Choose an amount below that.` };
  await db.wishlistItem.update({ where: { id: item.id }, data: { alertBelow: amount, alertSentAt: null, alertSentPrice: null } });
  return { ok: true, note: `We'll text you when it's KES ${amount.toLocaleString("en-KE")} or less.` };
}

export async function savedItems(customerId: string) {
  const rows = await db.wishlistItem.findMany({ where: { customerId }, orderBy: { createdAt: "desc" } });
  const out = [];
  for (const r of rows) {
    const p = await getProduct(r.erpProductId).catch(() => null);
    if (!p) {
      out.push({ row: r, product: null, price: null, dropped: false, href: null, available: false });
      continue;
    }
    const price = currentPrice(p);
    out.push({ row: r, product: p, price, dropped: r.savedPrice !== null && price < r.savedPrice, href: productHref(p), available: availability(p).orderable });
  }
  return out;
}

/**
 * Sends price alerts for products whose price is now at or below an alert.
 * Called on the ERP's catalog.changed event and by the daily job. Returns how many were sent.
 */
export async function checkPriceAlerts(productIds?: string[]): Promise<number> {
  const rows = await db.wishlistItem.findMany({ where: { alertBelow: { not: null }, ...(productIds ? { erpProductId: { in: productIds } } : {}) }, include: { customer: { select: { id: true, phone: true } } }, take: 2000 });
  if (!rows.length) return 0;
  const products = new Map((await getProducts()).map((p) => [p.id, p]));
  let sent = 0;
  for (const r of rows) {
    const p = products.get(r.erpProductId);
    if (!p || !availability(p).orderable) continue;
    const price = currentPrice(p);
    if (price > r.alertBelow!) continue;
    // One SMS per drop: only again if it falls further than last time.
    if (r.alertSentPrice !== null && price >= r.alertSentPrice) continue;
    if (r.customer.phone && (await wants(r.customer.id, "price_alerts", "sms"))) {
      const name = p.unit ? `${p.name.split(" — ")[0]} (Grade ${p.unit.passport.grade})` : p.name;
      await sendSms(r.customer.phone!, `Deed: ${name} is now KES ${price.toLocaleString("en-KE")}, below your alert of KES ${r.alertBelow!.toLocaleString("en-KE")}. ${absoluteUrl(productHref(p))} Stop alerts: ${absoluteUrl("/account/messages")}`);
      sent += 1;
    }
    await db.wishlistItem.update({ where: { id: r.id }, data: { alertSentAt: new Date(), alertSentPrice: price } });
  }
  return sent;
}

/**
 * "Notify me when it's back" on a sold-out product page: saves the item with a back-in-stock alert.
 * For a sold renewed unit the alert is for its model, since that exact laptop won't come back.
 */
export async function setStockAlert(customerId: string, productId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const p = await getProduct(productId);
  if (!p) return { ok: false, error: "That item is no longer on the store." };
  const data = { stockAlert: true, stockAlertModel: p.unit ? modelKey(p) : null, stockAlertSentAt: null };
  const existing = await db.wishlistItem.findUnique({ where: { customerId_erpProductId: { customerId, erpProductId: productId } } });
  if (existing) await db.wishlistItem.update({ where: { id: existing.id }, data });
  else {
    if ((await db.wishlistItem.count({ where: { customerId } })) >= MAX_SAVED) return { ok: false, error: `You can save up to ${MAX_SAVED} items.` };
    await db.wishlistItem.create({ data: { customerId, erpProductId: productId, savedPrice: currentPrice(p), ...data } });
  }
  return { ok: true };
}

/**
 * Sends back-in-stock alerts: one SMS per request, then the alert is spent. Called on the ERP's
 * catalog.changed event and by the daily job. Every waiting alert is checked, because a new renewed
 * unit has a new id. Returns how many were sent.
 */
export async function checkStockAlerts(): Promise<number> {
  const rows = await db.wishlistItem.findMany({ where: { stockAlert: true, stockAlertSentAt: null }, include: { customer: { select: { id: true, phone: true } } }, take: 2000 });
  if (!rows.length) return 0;
  const all = await getProducts();
  const byId = new Map(all.map((p) => [p.id, p]));
  let sent = 0;
  for (const r of rows) {
    const same = byId.get(r.erpProductId);
    const back = same && availability(same).orderable ? same : r.stockAlertModel ? all.find((p) => modelKey(p) === r.stockAlertModel && availability(p).orderable) : undefined;
    if (!back) continue;
    if (r.customer.phone && (await wants(r.customer.id, "price_alerts", "sms"))) {
      const name = back.unit ? `${back.name.split(" — ")[0]} (Grade ${back.unit.passport.grade})` : back.name;
      await sendSms(r.customer.phone, `Deed: ${name} is back in stock at KES ${currentPrice(back).toLocaleString("en-KE")}. ${absoluteUrl(productHref(back))} Stop alerts: ${absoluteUrl("/account/messages")}`);
      sent += 1;
    }
    await db.wishlistItem.update({ where: { id: r.id }, data: { stockAlert: false, stockAlertSentAt: new Date() } });
  }
  return sent;
}
