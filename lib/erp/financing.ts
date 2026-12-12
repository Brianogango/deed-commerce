import "server-only";

import { randomBytes } from "node:crypto";

import { erpCall, plainText } from "./call";
import { getProduct, isMockMode } from "./client";
import { ErpCommerceError, mockEndFinancing, mockFinancingDepositPaid, mockStartFinancing } from "./commerce";

/**
 * Pay later (A3.8, §6): a licensed financing partner decides and lends; Deed
 * never lends and never states credit terms of its own. The ERP talks to the
 * partner. The store asks which partners accept the basket, sends the customer
 * to the partner's own application page (where the partner shows its terms),
 * collects the deposit by M-Pesa, and releases the goods only after the
 * partner's authorised settlement reaches the ERP.
 *
 * ERP endpoints (to agree):
 *   POST /financing/offers           { lines, total } → [{ partnerId, partnerName, minDepositPct }]  partners that accept this basket
 *   POST /financing/applications     { erpOrderId, orderNumber, partnerId, customerPhone, total, returnUrl } → { applicationId, applyUrl, holdExpiresAt }
 *   GET  /financing/applications/{id} → { state, partnerName, depositAmount?, months?, history: [{ state, at }] }
 * Deposit: an ordinary M-Pesa prompt on the order (POST /payments/mpesa) for depositAmount.
 * Event: financing.status_changed { application_id, state }
 */

export type FinancingState = "submitted" | "approved" | "declined" | "deposit_paid" | "settled" | "cancelled" | "expired";
const STATES: FinancingState[] = ["submitted", "approved", "declined", "deposit_paid", "settled", "cancelled", "expired"];
export const isFinancingState = (s: unknown): s is FinancingState => typeof s === "string" && (STATES as string[]).includes(s);

export interface FinancingOffer {
  partnerId: string;
  partnerName: string;
  /** The partner's smallest deposit, as the partner states it; shown with its name, never as Deed's terms. */
  minDepositPct?: number;
}

export interface FinancingStatus {
  applicationId: string;
  state: FinancingState;
  partnerName: string;
  /** Set once approved: the partner's deposit and term. */
  depositAmount?: number;
  months?: number;
  history: { state: FinancingState; at: string }[];
}

/**
 * The partner's own application page: https, on a host we expect, so a bad
 * ERP reply can never send a customer elsewhere.
 */
export function partnerUrlAllowed(url: string): boolean {
  const hosts = (process.env.FINANCING_PARTNER_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  try {
    const u = new URL(url);
    return u.protocol === "https:" && hosts.includes(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Financing is switched on once a licensed partner is signed up, which is when
 * its application site is listed in FINANCING_PARTNER_HOSTS. Until then the
 * cart and checkout show Financing as "Coming soon" and no order can use it.
 */
export function financingSwitchedOn(): boolean {
  return (process.env.FINANCING_PARTNER_HOSTS ?? "").split(",").some((h) => h.trim());
}

/** The partners that accept this basket, or none while financing is switched off. */
export async function financingFor(input: { lines: { productId: string; quantity: number }[]; total: number }): Promise<FinancingOffer | undefined> {
  if (!financingSwitchedOn()) return undefined;
  return (await getFinancingOffers(input).catch(() => []))[0];
}

export async function getFinancingOffers(input: { lines: { productId: string; quantity: number }[]; total: number }): Promise<FinancingOffer[]> {
  if (!isMockMode()) {
    const r = await erpCall<unknown[] | null>("POST", "/financing/offers", input).catch(() => null);
    return (Array.isArray(r) ? r : [])
      .map((x) => x as Record<string, unknown>)
      .flatMap((x): FinancingOffer[] => {
        const partnerId = plainText(x.partnerId, 60);
        const partnerName = plainText(x.partnerName, 60);
        const pct = Number(x.minDepositPct);
        return partnerId && partnerName ? [{ partnerId, partnerName, minDepositPct: Number.isFinite(pct) && pct >= 0 && pct <= 100 ? Math.round(pct) : undefined }] : [];
      })
      .slice(0, 3);
  }
  // Sample partner: laptops and desktops from Deed, KES 10,000–300,000; never partner (vendor) items.
  if (input.total < 10_000 || input.total > 300_000) return [];
  for (const l of input.lines) {
    const p = await getProduct(l.productId);
    if (!p || (p.mode !== "deed_renewed" && p.mode !== "new_stocked") || !["laptops", "desktops-monitors"].includes(p.departmentSlug)) return [];
  }
  return [{ partnerId: "partner-a", partnerName: "Partner A", minDepositPct: 20 }];
}

export async function startFinancing(input: { erpOrderId: string; orderNumber: string; partnerId: string; customerPhone: string; total: number; returnUrl: string }): Promise<{ applicationId: string; applyUrl: string; holdExpiresAt: string }> {
  if (!isMockMode()) {
    const r = await erpCall<{ applicationId?: unknown; applyUrl?: unknown; holdExpiresAt?: unknown } | null>("POST", "/financing/applications", input);
    const applicationId = plainText(r?.applicationId, 80);
    const applyUrl = typeof r?.applyUrl === "string" ? r.applyUrl : "";
    const holdExpiresAt = plainText(r?.holdExpiresAt, 40);
    if (!applicationId || !holdExpiresAt || !partnerUrlAllowed(applyUrl)) throw new ErpCommerceError("Unexpected reply from POST /financing/applications");
    return { applicationId, applyUrl, holdExpiresAt };
  }
  const holdExpiresAt = mockStartFinancing(input.erpOrderId, 48 * 3600_000);
  if (!holdExpiresAt) throw new ErpCommerceError("No hold for this order");
  const applicationId = `fin_${randomBytes(6).toString("hex")}`;
  mock.apps.set(applicationId, { erpOrderId: input.erpOrderId, partnerName: "Partner A", state: "submitted", total: input.total, history: [{ state: "submitted", at: new Date().toISOString() }] });
  // The sample partner's application page, in this app (a relative link).
  return { applicationId, applyUrl: `/checkout/paylater-test/${applicationId}`, holdExpiresAt };
}

export async function getFinancing(applicationId: string): Promise<FinancingStatus | null> {
  if (!isMockMode()) {
    const r = await erpCall<Record<string, unknown> | null>("GET", `/financing/applications/${encodeURIComponent(applicationId)}`);
    if (!r || !isFinancingState(r.state)) return null;
    const deposit = Number(r.depositAmount);
    const months = Number(r.months);
    return {
      applicationId,
      state: r.state,
      partnerName: plainText(r.partnerName, 60) ?? "Financing partner",
      depositAmount: Number.isFinite(deposit) && deposit >= 0 ? Math.round(deposit) : undefined,
      months: Number.isInteger(months) && months > 0 ? months : undefined,
      history: (Array.isArray(r.history) ? r.history : [])
        .map((h) => h as Record<string, unknown>)
        .filter((h) => isFinancingState(h.state) && plainText(h.at, 40))
        .map((h) => ({ state: h.state as FinancingState, at: plainText(h.at, 40)! })),
    };
  }
  const a = mock.apps.get(applicationId);
  if (!a) return null;
  // The deposit prompt is booked by the sample ERP's M-Pesa.
  if (a.state === "approved" && mockFinancingDepositPaid(a.erpOrderId)) step(a, "deposit_paid");
  return { applicationId, state: a.state, partnerName: a.partnerName, depositAmount: a.depositAmount, months: a.months, history: [...a.history] };
}

// ---------------------------------------------------------------- mock (test sites)

interface MockApp {
  erpOrderId: string;
  partnerName: string;
  state: FinancingState;
  total: number;
  depositAmount?: number;
  months?: number;
  history: FinancingStatus["history"];
}
const g = globalThis as unknown as { __deedMockFinancing?: { apps: Map<string, MockApp> } };
const mock = (g.__deedMockFinancing ??= { apps: new Map() });

function step(a: MockApp, s: FinancingState) {
  a.state = s;
  a.history.push({ state: s, at: new Date().toISOString() });
}

function assertTestSite() {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
}

/** Sample partner's page: approve (20% deposit, 6 months) or decline. */
export function mockDecide(applicationId: string, approve: boolean): FinancingState | null {
  assertTestSite();
  const a = mock.apps.get(applicationId);
  if (!a || a.state !== "submitted") return a?.state ?? null;
  if (approve) {
    a.depositAmount = Math.round((a.total * 0.2) / 10) * 10;
    a.months = 6;
    step(a, "approved");
  } else {
    step(a, "declined");
    mockEndFinancing(a.erpOrderId, false);
  }
  return a.state;
}

/** Sample partner pays Deed, once the deposit is in. */
export function mockSettle(applicationId: string): FinancingState | null {
  assertTestSite();
  const a = mock.apps.get(applicationId);
  if (!a) return null;
  if (a.state === "approved" && mockFinancingDepositPaid(a.erpOrderId)) step(a, "deposit_paid");
  if (a.state !== "deposit_paid") return a.state;
  step(a, "settled");
  mockEndFinancing(a.erpOrderId, true);
  return a.state;
}

export function mockApplication(applicationId: string) {
  assertTestSite();
  const a = mock.apps.get(applicationId);
  return a ? { partnerName: a.partnerName, state: a.state, total: a.total } : null;
}
