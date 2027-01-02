import "server-only";

import { randomBytes } from "node:crypto";

import { availability, currentPrice } from "../catalog";
import { getProduct, isMockMode } from "./client";
import type {
  PromoCheck,
  CardPaymentResult,
  CreateOrderRequest,
  CreateReturnRequest,
  ErpReturnEvent,
  ErpReturnRef,
  ErpOrderEvent,
  ErpOrderRef,
  ErpOrderState,
  ErpPaymentStatus,
  Hold,
  HoldLine,
  HoldRefusal,
  HoldRequest,
  PaymentRequestResult,
  PaymentStatusResult,
} from "./commerce-types";

/**
 * ERP commerce calls (§5, §6, §11). Money is booked in the ERP before goods
 * are released (§1): the store asks the ERP to hold stock, create the sale
 * order and send the M-Pesa prompt, and treats an order as paid only when the
 * ERP says the payment is booked.
 *
 * With no ERP_BASE_URL, a mock ERP in this file plays the ERP's part so the
 * flow can be tried end to end. It is never used in production.
 */

const API_PREFIX = "/api/public/v1/commerce";
const TIMEOUT_MS = 10_000;

export class ErpCommerceError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ErpCommerceError";
  }
}

async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown, idempotencyKey?: string): Promise<{ status: number; data: T }> {
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const key = process.env.ERP_API_KEY;
  if (!key) throw new ErpCommerceError("ERP_API_KEY is not set.");
  let res: Response;
  try {
    res = await fetch(`${base}${API_PREFIX}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new ErpCommerceError(`ERP request failed: ${method} ${path} (${(err as Error).message})`);
  }
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  const data = json && typeof json === "object" && "data" in json ? json.data : json;
  if (res.status >= 500) throw new ErpCommerceError(`ERP returned ${res.status} for ${method} ${path}`, res.status);
  return { status: res.status, data };
}

// ---------------------------------------------------------------- holds (§5)

/** POST /holds. Returns the hold with authoritative prices, or why it was refused. */
export async function createHold(req: HoldRequest): Promise<{ hold: Hold } | { refusal: HoldRefusal }> {
  if (isMockMode()) return mock.createHold(req);
  const { status, data } = await call<Hold | HoldRefusal>("POST", "/holds", req);
  if (status === 200 || status === 201) return { hold: data as Hold };
  if (status === 409 || status === 422 || status === 429) return { refusal: data as HoldRefusal };
  throw new ErpCommerceError(`Unexpected ${status} from POST /holds`, status);
}

/** POST /promo-codes/check: what a promo code would take off these lines now. Nothing is held or used. */
export async function checkPromoCode(req: HoldRequest & { code: string }): Promise<PromoCheck> {
  if (isMockMode()) return mock.checkPromoCode(req);
  const { status, data } = await call<PromoCheck & { error?: string }>("POST", "/promo-codes/check", req);
  if (status === 200) return data;
  return { valid: false, code: req.code, reason: "unknown", message: data?.error || "That code can't be used." };
}

/** DELETE /holds/{id}. Releasing a hold that already ended is fine. */
export async function releaseHold(holdId: string): Promise<void> {
  if (isMockMode()) return mock.releaseHold(holdId);
  await call("DELETE", `/holds/${encodeURIComponent(holdId)}`);
}

// ---------------------------------------------------------------- orders

/** POST /orders with an idempotency key: a retry never creates a second sale order. */
export async function createErpOrder(req: CreateOrderRequest): Promise<ErpOrderRef> {
  if (isMockMode()) return mock.createOrder(req);
  const { status, data } = await call<ErpOrderRef>("POST", "/orders", req, req.idempotencyKey);
  if (status !== 200 && status !== 201) throw new ErpCommerceError(`Unexpected ${status} from POST /orders`, status);
  return data;
}

/** POST /orders/{id}/cancel: used when the customer abandons before paying. */
export async function cancelErpOrder(erpOrderId: string): Promise<void> {
  if (isMockMode()) return mock.cancelOrder(erpOrderId);
  await call("POST", `/orders/${encodeURIComponent(erpOrderId)}/cancel`);
}

// ---------------------------------------------------------------- payments (§6)

/** POST /payments/mpesa: the ERP sends the STK prompt through Daraja. Every prompt carries the order reference. */
export async function requestMpesaPayment(input: { erpOrderId: string; orderNumber: string; phone: string; amount: number; resend?: boolean }): Promise<PaymentRequestResult> {
  if (isMockMode()) return mock.requestPayment(input);
  if (process.env.SITE_ENV !== "production") throw new ErpCommerceError("M-Pesa is disabled on this test site.", 403);
  const { status, data } = await call<PaymentRequestResult>("POST", "/payments/mpesa", input);
  if (status !== 200 && status !== 201) throw new ErpCommerceError(`Unexpected ${status} from POST /payments/mpesa`, status);
  return data;
}

/**
 * M-Pesa prompts sent by the ERP straight through Safaricom. MPESA_PROMPTS=off while Deed has no live
 * Safaricom keys: customers then pay on Pesapal's page only, which takes cards and M-Pesa.
 */
export function mpesaPromptsOn(): boolean {
  return isMockMode() || (process.env.MPESA_PROMPTS ?? "").trim().toLowerCase() !== "off";
}

/**
 * Card payments are switched on once a card provider is set up (its hosted page
 * listed in CARD_PROVIDER_HOSTS). Test sites on the sample catalogue have a
 * stand-in card page, so card is on there. Until then card shows "Coming soon".
 */
export function cardSwitchedOn(): boolean {
  return isMockMode() || (process.env.CARD_PROVIDER_HOSTS ?? "").split(",").some((h) => h.trim());
}

/**
 * The provider's hosted page must be https on a host we expect, so a bad or
 * tampered ERP reply can never send a customer somewhere else (§6).
 */
export function cardCheckoutUrlAllowed(url: string): boolean {
  const hosts = (process.env.CARD_PROVIDER_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  try {
    const u = new URL(url);
    return u.protocol === "https:" && hosts.includes(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * POST /payments/card: the ERP opens a session with the card provider (hosted
 * page) for this order and amount. The store never sees card numbers; the
 * provider returns the customer to `returnUrl`, and the payment counts only
 * once the ERP has booked it.
 */
export async function requestCardPayment(input: { erpOrderId: string; orderNumber: string; amount: number; returnUrl: string }): Promise<CardPaymentResult> {
  if (isMockMode()) {
    const r = await mock.requestPayment({ ...input, phone: "", method: "card" });
    return { paymentRef: r.paymentRef, holdExpiresAt: r.holdExpiresAt, checkoutUrl: `/checkout/card-test/${r.paymentRef}` };
  }
  const { status, data } = await call<CardPaymentResult>("POST", "/payments/card", input);
  if (status !== 200 && status !== 201) throw new ErpCommerceError(`Unexpected ${status} from POST /payments/card`, status);
  if (!data?.paymentRef || !cardCheckoutUrlAllowed(data.checkoutUrl)) throw new ErpCommerceError("Card provider page not on an allowed host", 502);
  return data;
}

/** GET /payments/{ref}: "booked" only after the ERP has verified with Daraja and booked it. */
export async function getPaymentStatus(paymentRef: string): Promise<PaymentStatusResult> {
  if (isMockMode()) return mock.paymentStatus(paymentRef);
  const { status, data } = await call<PaymentStatusResult>("GET", `/payments/${encodeURIComponent(paymentRef)}`);
  if (status !== 200) throw new ErpCommerceError(`Unexpected ${status} from GET /payments`, status);
  return data;
}

// ---------------------------------------------------------------- returns (A3.3)

/** POST /returns: creates an ERP return order (RMA) in state "requested" against the original sale order. */
export async function createErpReturn(req: CreateReturnRequest): Promise<ErpReturnRef> {
  if (isMockMode()) return mockReturns.create(req);
  const { status, data } = await call<ErpReturnRef>("POST", "/returns", req);
  if (status !== 200 && status !== 201) throw new ErpCommerceError(`Unexpected ${status} from POST /returns`, status);
  return data;
}

// ================================================================ mock ERP

interface MockHold {
  hold: Hold;
  phone: string;
  customerRef: string;
  released: boolean;
}
interface MockPayment {
  ref: string;
  erpOrderId: string;
  holdId: string;
  status: ErpPaymentStatus;
  receipt?: string;
  method?: "mpesa" | "card";
  cardSummary?: string;
  resends: number;
}
interface MockOrder {
  erpOrderId: string;
  idempotencyKey: string;
  /** Confirm-then-pay orders get a payment window instead of a stock hold. */
  holdId?: string;
  state: ErpOrderState;
  fulfilment: CreateOrderRequest["fulfilment"];
  events: ErpOrderEvent[];
  /** Pay later (A3.8): the deposit doesn't pay the order; the partner's settlement does. */
  financing?: { depositPaid: boolean };
}
interface MockState {
  holds: Map<string, MockHold>;
  payments: Map<string, MockPayment>;
  orders: Map<string, MockOrder>;
  /** Renewed units sold for good (one serial, one customer). */
  soldUnits: Set<string>;
  returns?: Map<string, { req: CreateReturnRequest; state: ErpReturnEvent["state"]; financeApproved: boolean }>;
}

const g = globalThis as unknown as { __deedMockErp?: MockState };
const state: MockState = (g.__deedMockErp ??= { holds: new Map(), payments: new Map(), orders: new Map(), soldUnits: new Set() });

const HOLD_MS = 10 * 60_000;
const RESEND_MS = 5 * 60_000;
const id = (prefix: string) => `${prefix}_${randomBytes(6).toString("hex")}`;

function holdActive(h: MockHold, now = Date.now()) {
  return !h.released && Date.parse(h.hold.expiresAt) > now;
}

/** On the sample catalogue only: DEED10 takes 10% off every line, to test the promo code box. */
const MOCK_PROMO = { code: "DEED10", percent: 10 };

const mock = {
  async checkPromoCode(req: HoldRequest & { code: string }): Promise<PromoCheck> {
    const code = req.code.trim().toUpperCase();
    if (code !== MOCK_PROMO.code) return { valid: false, code, reason: "unknown", message: "We don't recognise that code." };
    // Priced exactly as the hold will be, without holding anything.
    const r = await mock.createHold({ ...req, promoCode: code }, { dryRun: true });
    if ("refusal" in r) return { valid: false, code, reason: "not_eligible", message: r.refusal.message };
    const discount = r.hold.discount ?? 0;
    return { valid: true, code, description: `${MOCK_PROMO.percent}% off (sample code)`, discount, lines: r.hold.lines.map((l) => ({ productId: l.productId, unitId: l.unitId, quantity: l.quantity, unitPrice: l.unitPrice, discount: (l.referencePrice ?? l.unitPrice) * l.quantity - l.unitPrice * l.quantity })), total: r.hold.total };
  },
  async createHold(req: HoldRequest, opts: { dryRun?: boolean } = {}): Promise<{ hold: Hold } | { refusal: HoldRefusal }> {
    const now = Date.now();
    const active = [...state.holds.values()].filter((h) => holdActive(h, now) && (h.phone === req.customerPhone || h.customerRef === req.customerRef));
    // §5: at most 3 active holds per customer and per phone number.
    if (active.length >= 3) {
      return { refusal: { reason: "hold_limit", message: "You already have 3 payments waiting. Finish or cancel one first.", productIds: [] } };
    }
    const lines: HoldLine[] = [];
    const unavailable: string[] = [];
    for (const l of req.lines) {
      const p = await getProduct(l.productId);
      if (!p || !availability(p).orderable) {
        unavailable.push(l.productId);
        continue;
      }
      if (p.unit) {
        const takenByHold = [...state.holds.values()].some((h) => holdActive(h, now) && h.hold.lines.some((x) => x.unitId === p.unit!.unitId));
        if (takenByHold || state.soldUnits.has(p.unit.unitId) || l.unitId !== p.unit.unitId) {
          unavailable.push(l.productId);
          continue;
        }
      } else {
        // Like the ERP: Deed's stock first, the rest ordered in from a vendor when one has it.
        const qty = p.mode === "new_stocked" ? p.stock.reduce((n, s) => n + s.quantity, 0) : 0;
        const fromStock = Math.min(qty, l.quantity);
        const rest = l.quantity - fromStock;
        const v = p.vendorOption;
        if (rest > 0) {
          if (!v?.orderable || (v.maxQty != null && rest > v.maxQty)) {
            unavailable.push(l.productId);
            continue;
          }
          const base = currentPrice(p, now);
          if (fromStock > 0) lines.push({ productId: p.id, quantity: fromStock, unitPrice: base, referencePrice: p.campaign && base !== p.price ? p.price : undefined, campaignId: base !== p.price ? p.campaign?.campaignId : undefined });
          lines.push({ productId: p.id, quantity: rest, unitPrice: v.price, sourced: { leadTimeDaysMin: v.leadTimeDaysMin, leadTimeDaysMax: v.leadTimeDaysMax, leadTimeMinutes: v.leadTimeMinutes } });
          continue;
        }
      }
      // Like the ERP: workshop parts are priced into the unit's line; Deed Care+ is its own line, sent as careId.
      const parts = p.unit?.upgrades.filter((g) => g.kind !== "care").flatMap((g) => g.options).filter((o) => l.upgradeOptionIds.includes(o.id)) ?? [];
      const plan = l.careId ? p.unit?.upgrades.find((g) => g.kind === "care")?.options.find((o) => o.id === l.careId && !o.included) : undefined;
      if (l.careId && !plan) {
        unavailable.push(l.productId);
        continue;
      }
      const extra = parts.reduce((n, o) => n + o.priceDelta, 0);
      const base = currentPrice(p, now);
      lines.push({
        productId: p.id,
        unitId: p.unit?.unitId,
        quantity: p.unit ? 1 : l.quantity,
        unitPrice: base + extra,
        referencePrice: p.campaign && base !== p.price ? p.price + extra : undefined,
        campaignId: base !== p.price ? p.campaign?.campaignId : undefined,
      });
      if (plan && p.unit) {
        const standard = p.unit.upgrades.find((g) => g.kind === "care")!.options.find((o) => o.included)?.months ?? p.warranty.months;
        lines.push({ productId: `${p.id}#care`, unitId: p.unit.unitId, quantity: 1, unitPrice: plan.priceDelta, care: { planId: plan.id, extraMonths: (plan.months ?? standard) - standard } });
      }
    }
    if (unavailable.length) {
      return { refusal: { reason: "unavailable", message: "Something in your cart has just sold or is no longer available.", productIds: unavailable } };
    }
    // The sample promo code: 10% off each item line (not Deed Care+), like the ERP takes a code off the held prices.
    const promo = req.promoCode?.trim().toUpperCase();
    if (promo && promo !== MOCK_PROMO.code) return { refusal: { reason: "promo_invalid", message: "That promo code can't be used. Remove it from your cart to continue.", productIds: [] } };
    const priced = promo
      ? lines.map((l) => (l.care ? l : { ...l, referencePrice: l.referencePrice ?? l.unitPrice, unitPrice: l.unitPrice - Math.round((l.unitPrice * MOCK_PROMO.percent) / 100) }))
      : lines;
    const before = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    const total = priced.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
    const hold: Hold = {
      holdId: id("hold"),
      expiresAt: new Date(now + HOLD_MS).toISOString(),
      lines: priced,
      total,
      ...(promo ? { promoCode: promo, discount: before - total } : {}),
    };
    if (opts.dryRun) return { hold };
    state.holds.set(hold.holdId, { hold, phone: req.customerPhone, customerRef: req.customerRef, released: false });
    return { hold };
  },

  async releaseHold(holdId: string) {
    const h = state.holds.get(holdId);
    if (h) h.released = true;
  },

  async createOrder(req: CreateOrderRequest): Promise<ErpOrderRef> {
    const existing = [...state.orders.values()].find((o) => o.idempotencyKey === req.idempotencyKey || (req.holdId && o.holdId === req.holdId));
    if (existing) return { erpOrderId: existing.erpOrderId };
    const erpOrderId = id("so");
    state.orders.set(erpOrderId, {
      erpOrderId,
      idempotencyKey: req.idempotencyKey,
      holdId: req.holdId,
      state: req.confirmThenPay ? "awaiting_vendor_confirmation" : "awaiting_payment",
      fulfilment: req.fulfilment,
      events: [],
    });
    return { erpOrderId };
  },

  async cancelOrder(erpOrderId: string) {
    const o = state.orders.get(erpOrderId);
    if (!o) return;
    o.state = "cancelled";
    if (o.holdId) await mock.releaseHold(o.holdId);
  },

  async requestPayment(input: { erpOrderId: string; phone: string; amount: number; resend?: boolean; method?: "mpesa" | "card" }): Promise<PaymentRequestResult> {
    const o = state.orders.get(input.erpOrderId);
    if (!o) throw new ErpCommerceError("Unknown order", 404);
    if (o.state === "awaiting_vendor_confirmation" || o.state === "unavailable") throw new ErpCommerceError("Not confirmed for payment", 409);
    if (!o.holdId || !state.holds.get(o.holdId) || !holdActive(state.holds.get(o.holdId)!)) {
      // Confirm-then-pay: open a 10-minute payment window for this prompt (no stock to hold).
      const holdId = id("win");
      state.holds.set(holdId, { hold: { holdId, expiresAt: new Date(Date.now() + HOLD_MS).toISOString(), lines: [], total: input.amount }, phone: input.phone, customerRef: o.erpOrderId, released: false });
      if (!o.holdId) o.holdId = holdId;
      else if (!state.holds.get(o.holdId) || !holdActive(state.holds.get(o.holdId)!)) o.holdId = holdId;
    }
    const h = state.holds.get(o.holdId)!;
    const method = input.method ?? "mpesa";
    const existing = [...state.payments.values()].find((p) => p.erpOrderId === input.erpOrderId && p.status === "pending" && (p.method ?? "mpesa") === method);
    if (existing && input.resend) {
      // §5: one resend extends the hold by 5 minutes.
      if (existing.resends === 0) h.hold.expiresAt = new Date(Date.parse(h.hold.expiresAt) + RESEND_MS).toISOString();
      existing.resends += 1;
      return { paymentRef: existing.ref, holdExpiresAt: h.hold.expiresAt };
    }
    const ref = id("pay");
    // A new attempt replaces any other attempt still waiting on this order.
    for (const p of state.payments.values()) if (p.erpOrderId === o.erpOrderId && p.status === "pending") p.status = "cancelled";
    state.payments.set(ref, { ref, erpOrderId: o.erpOrderId, holdId: o.holdId!, status: "pending", resends: 0, method });
    return { paymentRef: ref, holdExpiresAt: h.hold.expiresAt };
  },

  async paymentStatus(ref: string): Promise<PaymentStatusResult> {
    const p = state.payments.get(ref);
    if (!p) throw new ErpCommerceError("Unknown payment", 404);
    const h = state.holds.get(p.holdId);
    if (p.status === "pending" && h && !holdActive(h)) p.status = "expired";
    return { paymentRef: ref, status: p.status, mpesaReceipt: p.receipt, cardSummary: p.cardSummary, holdExpiresAt: h?.hold.expiresAt };
  },
};

// ---------------------------------------------------------------- mock controls (development only)

function assertMock() {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
}

/** Plays the customer's side of the M-Pesa prompt: enter the PIN, cancel, or let it time out. */
export function mockSetPaymentOutcome(paymentRef: string, outcome: "booked" | "cancelled" | "expired") {
  assertMock();
  const p = state.payments.get(paymentRef);
  if (!p || p.status !== "pending") return;
  const h = state.holds.get(p.holdId);
  if (outcome === "expired" && h) {
    h.hold.expiresAt = new Date(Date.now() - 1000).toISOString();
    p.status = "expired";
    return;
  }
  p.status = outcome;
  if (outcome === "booked") {
    if (p.method === "card") p.cardSummary = "Visa ••4242";
    else p.receipt = `SKL4${randomBytes(3).toString("hex").toUpperCase()}`;
    const o = state.orders.get(p.erpOrderId);
    // A pay-later deposit: the units stay held until the partner pays Deed.
    if (o?.financing) {
      o.financing.depositPaid = true;
      return;
    }
    if (o) o.state = "paid";
    h?.hold.lines.forEach((l) => l.unitId && state.soldUnits.add(l.unitId));
    if (h) h.released = true;
  }
}

/** Sample ERP, pay later (A3.8): the partner is deciding, so the hold lasts while it does. */
export function mockStartFinancing(erpOrderId: string, holdMs: number): string | undefined {
  assertMock();
  const o = state.orders.get(erpOrderId);
  const h = o?.holdId ? state.holds.get(o.holdId) : undefined;
  if (!o || !h) return undefined;
  o.financing = { depositPaid: false };
  h.hold.expiresAt = new Date(Date.now() + holdMs).toISOString();
  return h.hold.expiresAt;
}

export function mockFinancingDepositPaid(erpOrderId: string): boolean {
  assertMock();
  return state.orders.get(erpOrderId)?.financing?.depositPaid ?? false;
}

/** The partner paid Deed: the order is paid and the units are sold. Or the application ended: release them. */
export function mockEndFinancing(erpOrderId: string, settled: boolean) {
  assertMock();
  const o = state.orders.get(erpOrderId);
  const h = o?.holdId ? state.holds.get(o.holdId) : undefined;
  if (!o) return;
  if (settled) {
    o.state = "paid";
    h?.hold.lines.forEach((l) => l.unitId && state.soldUnits.add(l.unitId));
  } else o.state = "cancelled";
  if (h) h.released = true;
}

const NEXT_STATE: Partial<Record<ErpOrderState, { collect: ErpOrderState; delivery: ErpOrderState; note: (o: MockOrder) => string }>> = {
  ordered_from_vendor: { collect: "preparing", delivery: "preparing", note: () => "Received from our partner and checked" },
  paid: { collect: "preparing", delivery: "preparing", note: () => "Packed and sealed, checked against the serial" },
  preparing: {
    collect: "ready_to_collect",
    delivery: "out_for_delivery",
    note: (o) => (o.fulfilment.type === "collect" ? "At the collection point. We've sent your code by SMS." : "With the rider"),
  },
  ready_to_collect: { collect: "collected", delivery: "collected", note: () => "Collected. Enjoy it." },
  out_for_delivery: { collect: "delivered", delivery: "delivered", note: () => "Delivered" },
};

/** Moves a mock order one step along §7 and returns the event the ERP would send. */
export function mockAdvanceOrder(erpOrderId: string): ErpOrderEvent | null {
  assertMock();
  const o = state.orders.get(erpOrderId);
  if (!o) return null;
  const step = NEXT_STATE[o.state];
  if (!step) return null;
  o.state = step[o.fulfilment.type];
  const event: ErpOrderEvent = { eventId: id("evt"), state: o.state, note: step.note(o), at: new Date().toISOString() };
  if (o.state === "preparing") event.invoiceNumber = `INV-${new Date().getFullYear()}-${String(1000 + (randomBytes(2).readUInt16BE(0) % 9000))}`;
  if (o.state === "ready_to_collect") {
    event.collectionCode = String(1000 + (randomBytes(2).readUInt16BE(0) % 9000));
    event.collectBy = new Date(Date.now() + 7 * 86_400_000).toISOString();
  }
  o.events.push(event);
  return event;
}

// ---------------------------------------------------------------- mock returns

const AUTO_APPROVE = 10_000;

const mockReturns = {
  async create(req: CreateReturnRequest): Promise<ErpReturnRef> {
    state.returns ??= new Map();
    const returnId = id("rma");
    state.returns.set(returnId, { req, state: "requested", financeApproved: req.refundAmount <= AUTO_APPROVE });
    return { returnId, number: `R-${2000 + state.returns.size + (randomBytes(1)[0]! % 90) * 10}` };
  },
};

/**
 * Moves a mock return one step, as staff working the ERP After-sales queue
 * would: approve (Finance first above KES 10,000), receive, refund or replace.
 */
export function mockAdvanceReturn(returnId: string): ErpReturnEvent | null {
  assertMock();
  const r = state.returns?.get(returnId);
  if (!r) return null;
  const refund = r.req.preferredResolution === "refund";
  if (r.state === "requested" && !r.financeApproved) {
    r.financeApproved = true;
    return { returnId, state: "requested", refundStatus: "approved", note: "Finance approved the refund" };
  }
  const next: Partial<Record<ErpReturnEvent["state"], ErpReturnEvent["state"]>> = { requested: "approved", approved: "received", received: refund ? "refunded" : "replaced" };
  const to = next[r.state];
  if (!to) return null;
  r.state = to;
  if (to === "approved") return { returnId, state: to, refundStatus: refund ? "approved" : undefined, note: "Approved. Bring it to your collection point, or we collect it." };
  if (to === "received") return { returnId, state: to, creditNote: refund ? `CN-${new Date().getFullYear()}-${String(100 + (randomBytes(1)[0]! % 900))}` : undefined, refundStatus: refund ? "sent" : undefined, note: "Received and checked" };
  return { returnId, state: to, refundStatus: refund ? "completed" : undefined, note: refund ? "Refunded to your M-Pesa" : "Replacement ready" };
}

/** Plays the partner's answer for a confirm-then-pay order (A2.8): available at the confirmed price, or not. */
export function mockConfirmVendor(erpOrderId: string, outcome: "available" | "unavailable"): ErpOrderEvent | null {
  assertMock();
  const o = state.orders.get(erpOrderId);
  if (!o || o.state !== "awaiting_vendor_confirmation") return null;
  o.state = outcome === "available" ? "awaiting_payment" : "unavailable";
  // Tomorrow 18:00 in Nairobi (UTC+3).
  const deadline = new Date();
  deadline.setUTCDate(deadline.getUTCDate() + 1);
  deadline.setUTCHours(15, 0, 0, 0);
  const event: ErpOrderEvent = {
    eventId: id("evt"),
    state: o.state,
    at: new Date().toISOString(),
    note: outcome === "available" ? "Our partner confirmed stock and price" : "Our partner no longer has this item",
    ...(outcome === "available" ? { priceValidUntil: deadline.toISOString() } : {}),
  };
  o.events.push(event);
  return event;
}

/**
 * GET /orders/{id}/receipt: the paid order's receipt on Deed's letterhead (logo,
 * layout and footer shared with the ERP's invoices). Null when the ERP has no
 * receipt for it yet, or on a test site with no ERP; the store then falls back
 * to its own plain receipt.
 */
export async function getOrderReceiptPdf(erpOrderId: string): Promise<{ filename: string; body: ArrayBuffer } | null> {
  if (isMockMode()) return null;
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const path = `/orders/${encodeURIComponent(erpOrderId)}/receipt`;
  const res = await fetch(`${base}/api/public/v1/commerce${path}`, {
    headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/pdf" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!res || !res.ok || !(res.headers.get("content-type") ?? "").includes("pdf")) return null;
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1];
  return { filename: name && /^[\w.\-]+$/.test(name) ? name : `Deed-receipt.pdf`, body: await res.arrayBuffer() };
}
