"use server";

import { localize } from "@/lib/i18n/messages";

import { revalidateStore } from "@/lib/revalidate";
import { redirect } from "next/navigation";

import { getSession, sinceSignIn } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { mpesaPromptsOn } from "@/lib/erp/commerce";
import { absoluteUrl } from "@/lib/site";
import { shopRules } from "@/lib/shop-rules";
import { loadStoreProfile } from "@/lib/store-profile";
import { cancelPlan, createPlan, getPlan, mockPlanPriceChange, mockSettleTopUp, topUpPlan } from "@/lib/erp/plans";
import { normaliseKenyanPhone } from "@/lib/phone";

export interface PlanFormState {
  error?: string;
}

async function ownPlan(id: string) {
  const s = await getSession();
  if (!s) return null;
  const ref = await db.savingsPlan.findFirst({ where: { id, customerId: s.customerId, ...sinceSignIn(s) } });
  return ref ? { ref, session: s } : null;
}

async function startPlanActionInner(_prev: PlanFormState, form: FormData): Promise<PlanFormState> {
  const s = await getSession();
  const productId = String(form.get("productId") ?? "");
  if (!s) redirect(`/sign-in?next=${encodeURIComponent(`/account/lipa-pole-pole/new?product=${productId}`)}`);
  if (form.get("accept") !== "on") return { error: "Please read and accept the plan terms." };
  const amount = Math.round(Number(form.get("amount")));
  const frequency = form.get("frequency") === "monthly" ? "monthly" : "weekly";
  await loadStoreProfile();
  const min = shopRules().minTopUp;
  if (!Number.isFinite(amount) || amount < min) return { error: `Contributions start at KES ${min.toLocaleString("en-KE")}.` };
  const phone = normaliseKenyanPhone(String(form.get("phone") ?? "")) ?? s.customer.phone;
  if (!phone) return { error: "Enter the M-Pesa number that will pay, like 0712 345 678." };
  try {
    const plan = await createPlan({ customerRef: s.customerId, phone, referenceProductId: productId, amount, frequency });
    const ref = await db.savingsPlan.create({ data: { customerId: s.customerId, erpPlanId: plan.planId, number: plan.number } });
    const page = `/account/lipa-pole-pole/${ref.id}`;
    // The plan is kept even when the payment page can't open: the customer pays from the plan's own page.
    const paid = await topUpPlan(plan.planId, phone, amount, absoluteUrl(page)).catch((err) => {
      if (mpesaPromptsOn()) throw err;
      console.error("[plans] payment page failed", err);
      return null;
    });
    redirect(paid?.checkoutUrl ?? page);
  } catch (err) {
    if ((err as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw err;
    console.error("[plans] create failed", err);
    return { error: "We can't reach our system right now. Nothing has been charged; try again shortly." };
  }
}

async function topUpActionInner(id: string, amount: number): Promise<{ error?: string; url?: string }> {
  const own = await ownPlan(id);
  if (!own) return { error: "Sign in again to continue." };
  try {
    if (!own.session.customer.phone) return { error: "Add a phone number to your account to pay by M-Pesa." };
    const r = await topUpPlan(own.ref.erpPlanId, own.session.customer.phone, Math.round(amount), absoluteUrl(`/account/lipa-pole-pole/${id}`));
    if (r.checkoutUrl) return { url: r.checkoutUrl };
  } catch (err) {
    return { error: (err as Error).message.includes("start at") ? `Top-ups start at KES ${shopRules().minTopUp.toLocaleString("en-KE")}.` : mpesaPromptsOn() ? "We couldn't send the prompt. Try again shortly." : "The payment page isn't available right now. Nothing has been charged; try again shortly." };
  }
  revalidateStore(`/account/lipa-pole-pole/${id}`);
  return {};
}

export async function cancelPlanAction(id: string): Promise<void> {
  const own = await ownPlan(id);
  if (!own) return;
  await cancelPlan(own.ref.erpPlanId);
  revalidateStore(`/account/lipa-pole-pole/${id}`);
}

/** Test sites only. */
export async function mockTopUpAction(id: string, outcome: "booked" | "cancelled"): Promise<void> {
  const own = await ownPlan(id);
  if (!own) return;
  mockSettleTopUp(own.ref.erpPlanId, outcome);
  revalidateStore(`/account/lipa-pole-pole/${id}`);
}

/** Test sites only. */
export async function mockPriceAction(id: string, delta: number): Promise<void> {
  const own = await ownPlan(id);
  if (!own) return;
  await mockPlanPriceChange(own.ref.erpPlanId, delta);
  revalidateStore(`/account/lipa-pole-pole/${id}`);
}

export async function planStatus(id: string) {
  const own = await ownPlan(id);
  if (!own) return null;
  const p = await getPlan(own.ref.erpPlanId);
  return p ? { saved: p.saved, pending: Boolean(p.pendingPaymentRef), state: p.state } : null;
}

export async function startPlanAction(...args: Parameters<typeof startPlanActionInner>) {
  return localize(await startPlanActionInner(...args));
}

export async function topUpAction(...args: Parameters<typeof topUpActionInner>) {
  return localize(await topUpActionInner(...args));
}
