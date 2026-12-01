"use server";

import { localize } from "@/lib/i18n/messages";

import { revalidateStore } from "@/lib/revalidate";

import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode, mockSetPrice, getProduct } from "@/lib/erp/client";
import { currentPrice } from "@/lib/catalog";
import { checkPriceAlerts, setAlert, toggleSaved } from "@/lib/saved";

async function toggleSavedActionInner(productId: string): Promise<{ saved?: boolean; error?: string; signIn?: boolean }> {
  const session = await getSession();
  if (!session) return { signIn: true };
  const r = await toggleSaved(session.customerId, String(productId).slice(0, 100));
  revalidateStore("/account/saved");
  return r;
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
