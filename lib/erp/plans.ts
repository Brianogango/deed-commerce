import { fillRules, shopRules } from "@/lib/shop-rules";
import "server-only";

import { randomBytes } from "node:crypto";

import { currentPrice } from "../catalog";
import { getProduct, isMockMode } from "./client";
import { cardCheckoutUrlAllowed, ErpCommerceError, mpesaPromptsOn } from "./commerce";

/**
 * Lipa Pole Pole plans (§5, §6, A1.18, A3.7). Plans save toward a
 * specification, not a specific machine; a unit is allocated when the plan is
 * paid in full. Contributions are ERP customer deposits (account 3100); the
 * balance is always read from the ERP.
 *
 * ERP endpoints (§11 lists POST /plans and GET /plans/{id}; the rest are to agree):
 *   POST /plans                    create a plan
 *   GET  /plans/{id}               the plan with its balance and contributions
 *   POST /plans/{id}/topups        M-Pesa prompt against the plan reference → { paymentRef }; with returnUrl,
 *                                  Pesapal's payment page → { paymentRef, checkoutUrl }
 *   GET  /payments/{ref}           as for orders
 *   POST /plans/{id}/cancel        cancel and refund the savings to M-Pesa
 */

export interface PlanSpec {
  /** Catalogue product the plan was started from; the price follows this specification. */
  referenceProductId: string;
  label: string;
  note: string;
}

export interface Plan {
  planId: string;
  number: string;
  state: "active" | "completed" | "cancelled";
  spec: PlanSpec;
  /** Today's price for the specification (falls with the price; §A1.18). */
  target: number;
  saved: number;
  schedule: { amount: number; frequency: "weekly" | "monthly" };
  nextDueAt: string | null;
  contributions: { at: string; amount: number; receipt: string }[];
  lastPriceChange?: { from: number; to: number; at: string };
  terms: string;
  pendingPaymentRef?: string;
  allocatedOrderNumber?: string;
}

export interface CreatePlanInput {
  customerRef: string;
  phone: string;
  referenceProductId: string;
  amount: number;
  frequency: "weekly" | "monthly";
}


async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const res = await fetch(`${base}/api/public/v1/commerce${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch((e) => {
    throw new ErpCommerceError(`ERP request failed: ${method} ${path} (${(e as Error).message})`);
  });
  if (!res.ok) throw new ErpCommerceError(`ERP returned ${res.status} for ${method} ${path}`, res.status);
  const json = await res.json();
  return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
}

export async function specFor(productId: string): Promise<{ spec: PlanSpec; price: number } | null> {
  const p = await getProduct(productId);
  if (!p) return null;
  const model = p.name.split(" — ")[0]!;
  const build = p.name.split(" — ")[1];
  const grade = p.unit?.passport.grade;
  return {
    price: currentPrice(p),
    spec: {
      referenceProductId: p.id,
      label: [model, build, grade ? `Grade ${grade}` : null].filter(Boolean).join(" · "),
      note: grade ? "Any unit meeting this grade, not a specific machine" : "A new, sealed unit of this model",
    },
  };
}

export async function createPlan(input: CreatePlanInput): Promise<Plan> {
  if (isMockMode()) return mockPlans.create(input);
  return call<Plan>("POST", "/plans", input);
}

export async function getPlan(planId: string): Promise<Plan | null> {
  if (isMockMode()) return mockPlans.get(planId);
  return call<Plan>("GET", `/plans/${encodeURIComponent(planId)}`).catch((e) => {
    if (e instanceof ErpCommerceError && e.status === 404) return null;
    throw e;
  });
}

/**
 * Pay into a plan: an M-Pesa prompt, or while the ERP sends none (MPESA_PROMPTS=off) Pesapal's page, where the
 * customer goes to `checkoutUrl` and comes back to `returnUrl`.
 */
export async function topUpPlan(planId: string, phone: string, amount: number, returnUrl?: string): Promise<{ paymentRef: string; checkoutUrl?: string }> {
  // The ERP decides the smallest payment: a plan keeps the one it was set up with, and the last one may be less.
  if (isMockMode()) {
    const min = shopRules().minTopUp;
    if (amount < min) throw new ErpCommerceError(`Top-ups start at KES ${min}`, 422);
    return mockPlans.topUp(planId, phone, amount);
  }
  if (process.env.SITE_ENV !== "production") throw new ErpCommerceError("M-Pesa is disabled on this test site.", 403);
  const path = `/plans/${encodeURIComponent(planId)}/topups`;
  if (mpesaPromptsOn()) return call("POST", path, { phone, amount });
  const r = await call<{ paymentRef: string; checkoutUrl?: string }>("POST", path, { phone, amount, returnUrl });
  if (!r.checkoutUrl || !cardCheckoutUrlAllowed(r.checkoutUrl)) throw new ErpCommerceError("Payment page not on an allowed host", 502);
  return r;
}

export async function cancelPlan(planId: string): Promise<void> {
  if (isMockMode()) return mockPlans.cancel(planId);
  await call("POST", `/plans/${encodeURIComponent(planId)}/cancel`);
}

// ================================================================ mock

interface MockPlan extends Plan {
  customerRef: string;
  phone: string;
  lastKnownPrice: number;
  priceOverride?: number;
  pending?: { ref: string; amount: number; status: "pending" | "booked" | "cancelled" };
}

const g = globalThis as unknown as { __deedMockPlans?: Map<string, MockPlan> };
const plans = (g.__deedMockPlans ??= new Map());

const MOCK_TERMS = [
  "You're saving toward a specification at today's price. If the price falls while you save, your target falls with it.",
  "If the price rises, you choose: top up the difference, choose another item for the amount saved, or cancel and get your savings back.",
  "No interest and no credit check. Top up any amount from KES {minTopUp}, any day, by M-Pesa or card.",
  "Your savings are held by Deed as a refundable deposit. We allocate a unit when the plan is paid in full and send your collection code by SMS.",
].join("\n");

/**
 * The terms shown before a plan starts. TODO(Deed): confirm with the lawyer and
 * Finance (the design shows both "less KES 500" and "full refund" on cancelling;
 * §5 says "locked price" while A1.18 lets a rise be topped up). The ERP should
 * own this text and return it with the plan.
 */
export function planTerms(): string {
  return fillRules(MOCK_TERMS);
}

function nextDue(frequency: "weekly" | "monthly", from = new Date()): string {
  const d = new Date(from);
  if (frequency === "weekly") d.setDate(d.getDate() + 7);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}

async function refreshTarget(p: MockPlan) {
  if (p.state !== "active") return;
  const price = p.priceOverride ?? (await specFor(p.spec.referenceProductId))?.price;
  if (price === undefined || price === p.lastKnownPrice) return;
  p.lastPriceChange = { from: p.lastKnownPrice, to: price, at: new Date().toISOString() };
  p.lastKnownPrice = price;
  // A1.18: a lower price lowers the target automatically; a higher one waits for the customer's choice.
  if (price < p.target) p.target = Math.max(price, p.saved);
}

const mockPlans = {
  async create(input: CreatePlanInput): Promise<Plan> {
    const s = await specFor(input.referenceProductId);
    if (!s) throw new ErpCommerceError("Unknown product", 404);
    const planId = `plan_${randomBytes(6).toString("hex")}`;
    const p: MockPlan = {
      planId,
      number: `LPP-${String(1000 + plans.size + Math.floor(Math.random() * 8000)).padStart(4, "0")}`,
      state: "active",
      spec: s.spec,
      target: s.price,
      saved: 0,
      schedule: { amount: input.amount, frequency: input.frequency },
      nextDueAt: new Date().toISOString(),
      contributions: [],
      terms: fillRules(MOCK_TERMS),
      customerRef: input.customerRef,
      phone: input.phone,
      lastKnownPrice: s.price,
    };
    plans.set(planId, p);
    return mockPlans.view(p);
  },
  async get(planId: string): Promise<Plan | null> {
    const p = plans.get(planId);
    if (!p) return null;
    await refreshTarget(p);
    return mockPlans.view(p);
  },
  async topUp(planId: string, phone: string, amount: number) {
    const p = plans.get(planId);
    if (!p || p.state !== "active") throw new ErpCommerceError("Plan not active", 409);
    const ref = `pay_${randomBytes(6).toString("hex")}`;
    p.pending = { ref, amount: Math.min(amount, p.target - p.saved), status: "pending" };
    p.phone = phone;
    return { paymentRef: ref };
  },
  async cancel(planId: string) {
    const p = plans.get(planId);
    if (p && p.state === "active") p.state = "cancelled";
  },
  view(p: MockPlan): Plan {
    const { customerRef: _c, phone: _p, pending, lastKnownPrice: _l, priceOverride: _o, ...rest } = p;
    void [_c, _p, _l, _o];
    return { ...rest, pendingPaymentRef: pending?.status === "pending" ? pending.ref : undefined };
  },
};

function assertMock() {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
}

/** Test sites only: the customer enters their PIN (or cancels) for a plan top-up. */
export function mockSettleTopUp(planId: string, outcome: "booked" | "cancelled") {
  assertMock();
  const p = plans.get(planId);
  if (!p?.pending || p.pending.status !== "pending") return;
  p.pending.status = outcome;
  if (outcome === "cancelled") return;
  p.saved += p.pending.amount;
  p.contributions.unshift({ at: new Date().toISOString(), amount: p.pending.amount, receipt: `SKL${randomBytes(3).toString("hex").toUpperCase()}` });
  p.nextDueAt = p.saved >= p.target ? null : nextDue(p.schedule.frequency);
  if (p.saved >= p.target) {
    p.state = "completed";
    p.allocatedOrderNumber = `DC-${Math.floor(10000 + Math.random() * 89999)}`;
  }
}

/** Test sites only: change the specification's price, as a campaign or a cost change would. */
export async function mockPlanPriceChange(planId: string, delta: number) {
  assertMock();
  const p = plans.get(planId);
  if (!p || p.state !== "active") return;
  p.priceOverride = Math.max(1000, p.lastKnownPrice + delta);
  await refreshTarget(p);
}

/** The rise waiting for the customer's choice, if any. */
export function pendingRise(plan: Plan): number {
  const c = plan.lastPriceChange;
  return c && c.to > plan.target ? c.to - plan.target : 0;
}
