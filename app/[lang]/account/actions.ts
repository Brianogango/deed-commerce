"use server";

import { localize } from "@/lib/i18n/messages";

import { redirect } from "next/navigation";

import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";

export interface VerifyState {
  error?: string;
}

/**
 * Recycled-number check (§9): after a long gap, addresses, orders and
 * warranties stay hidden until the customer proves they're the same person,
 * here with the number of a past order.
 */
async function verifyPastOrderInner(_prev: VerifyState, form: FormData): Promise<VerifyState> {
  const session = await getSession();
  const next = safeNext(form.get("next"));
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const raw = String(form.get("orderNumber") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const number = /^DC-?\d{5,7}$/.test(raw) ? raw.replace(/^DC-?/, "DC-") : raw;
  const match = await db.order.findFirst({ where: { customerId: session.customerId, number, createdAt: { lt: session.createdAt } } });
  if (!match) return { error: "That doesn't match an order on this account. Check your SMS receipts, or visit a Deed shop with your ID." };
  await db.session.update({ where: { id: session.id }, data: { fullAccess: true } });
  redirect(next);
}

/** Shop on without past history; it stays hidden until staff check ID or the order number is found. */
export async function continueWithoutHistory(form: FormData): Promise<void> {
  redirect(safeNext(form.get("next"), "/"));
}

export async function verifyPastOrder(...args: Parameters<typeof verifyPastOrderInner>) {
  return localize(await verifyPastOrderInner(...args));
}
