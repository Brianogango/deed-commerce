"use server";

import { actionLang, localize, translateMessage } from "@/lib/i18n/messages";

import { revalidateStore } from "@/lib/revalidate";

import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode, mockSetPrice, getProduct } from "@/lib/erp/client";
import { currentPrice } from "@/lib/catalog";
import { addSavedItems, checkPriceAlerts, setAlert, setStockAlert, toggleSaved } from "@/lib/saved";

async function toggleSavedActionInner(productId: string): Promise<{ saved?: boolean; error?: string; signIn?: boolean }> {
  const session = await getSession();
  if (!session) return { signIn: true };
  // No revalidate: the saved page is drawn per customer on every visit, and a revalidate here made Next.js
  // rebuild the page the heart was tapped on before answering (the heart sat greyed out for seconds).
  return toggleSaved(session.customerId, String(productId).slice(0, 100));
}

/** "Notify me when it's back". Guests sign in first; an SMS needs a phone number on the account. */
export async function notifyWhenBackAction(productId: string): Promise<{ ok?: boolean; signIn?: boolean; needPhone?: boolean; error?: string }> {
  const session = await getSession();
  if (!session) return { signIn: true };
  if (!session.customer.phone) return { needPhone: true };
  const r = await setStockAlert(session.customerId, String(productId).slice(0, 100));
  revalidateStore("/account/saved");
  return r.ok ? { ok: true } : { error: translateMessage(r.error, await actionLang()) };
}

/** Moves the items a guest saved in this browser to the account they just signed in to. */
export async function mergeSavedAction(productIds: string[]): Promise<{ merged: number }> {
  const session = await getSession();
  if (!session || !Array.isArray(productIds)) return { merged: 0 };
  const ids = productIds.map((x) => String(x).slice(0, 100)).filter(Boolean);
  const merged = await addSavedItems(session.customerId, ids);
  if (merged) revalidateStore("/account/saved");
  return { merged };
}

async function setAlertActionInner(productId: string, below: string): Promise<{ ok?: string; error?: string }> {
  const session = await getSession();
  if (!session) return { error: "Sign in again to continue." };
  const amount = below.trim() === "" ? null : Number(below.replace(/[^\d]/g, ""));
  const r = await setAlert(session.customerId, productId, amount);
  revalidateStore("/account/saved");
  return r.ok ? { ok: r.note ?? "Alert removed." } : { error: r.error };
}

/** Test sites only: the ERP lowers a price; the catalog.changed event then checks alerts. */
export async function mockDropPriceAction(productId: string): Promise<void> {
  if (!isMockMode() || process.env.SITE_ENV === "production") return;
  const session = await getSession();
  if (!session || !(await db.wishlistItem.findFirst({ where: { customerId: session.customerId, erpProductId: productId } }))) return;
  const p = await getProduct(productId);
  if (!p) return;
  mockSetPrice(productId, Math.round((currentPrice(p) * 0.85) / 100) * 100);
  await checkPriceAlerts([productId]);
  revalidateStore("/account/saved");
}

export async function toggleSavedAction(...args: Parameters<typeof toggleSavedActionInner>) {
  return localize(await toggleSavedActionInner(...args));
}

export async function setAlertAction(...args: Parameters<typeof setAlertActionInner>) {
  return localize(await setAlertActionInner(...args));
}
