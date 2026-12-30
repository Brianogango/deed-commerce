import "server-only";

import { randomBytes } from "node:crypto";

import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";
import { isRepairState, type Repair } from "./repairs";

/**
 * Business portal data from the ERP (A4). Figures come from the ERP: credit from
 * the client company's limit and open invoices, devices from serials sold to the
 * organisation, quotations from ERP sales. Prices are the store's own: there are
 * no contract prices, and a discount comes on a quotation. The portal never edits them.
 *
 * Endpoints to agree (none are in the §11 list yet):
 *   GET  /companies/lookup?kraPin=          is the company already a Deed client? (name, address, on the portal?)
 *   POST /companies                         register or link a client company (pending review); 409 already_registered
 *   POST /companies/{id}/contacts           a portal user becomes a contact under the company
 *   GET  /companies/{id}                    status, credit limit, used, overdue, terms
 *   GET  /companies/{id}/catalogue          (not used: the portal sells at store prices)
 *   GET  /companies/{id}/budgets            budgets by cost centre
 *   GET  /companies/{id}/quotations         quotations and RFQs
 *   POST /companies/{id}/rfqs               off-catalogue request → quotation
 *   GET  /companies/{id}/orders             orders, LPOs and delivery evidence
 *   POST /orders/{orderNumber}/lpo          attach the signed LPO { companyId, lpo, signed, by, file: { type, name, base64 } }
 *   GET  /orders/{orderNumber}/lpo?companyId=  the latest signed copy, for that company only
 *   GET  /companies/{id}/invoices           statement
 *   GET  /companies/{id}/devices            serials sold to the organisation
 *   POST /companies/{id}/repairs            one repair request for several serials { serials, note, contactName, contactPhone }
 *   POST /companies/{id}/resubmit           corrected details after Deed declined a registration
 *   POST /companies/{id}/credit-applications  apply for a credit line (after the third paid order)
 *   POST /orders (paymentMethod: company_credit | upfront) — the ERP re-confirms credit,
 *        or for upfront returns the proforma and where to pay it
 *   webhook company.status_changed          Deed approved or declined a registration
 */

export type CompanyStatus = "pending_review" | "active" | "declined";
export const isCompanyStatus = (v: unknown): v is CompanyStatus => v === "pending_review" || v === "active" || v === "declined";

/** Paid orders before a company may apply for credit (the promise on /business). */
export const PAID_ORDERS_FOR_CREDIT = 3;

export interface CreditApplication {
  reference: string;
  status: "under_review" | "approved" | "declined";
  requestedLimit: number;
  submittedAt: string;
  note?: string;
  /** The ERP's own application page, while the company still has to fill in the form or send more. */
  formUrl?: string;
  formStep?: "to_fill" | "info_requested";
}

export type CompanyLookup = { found: false } | { found: true; companyId: string; name: string; registrationNumber: string | null; address: string | null; onPortal: boolean };

/** The ERP refused a registration because the company already has a portal account. */
export class AlreadyRegisteredError extends Error {}

export type CreditBasis = "both" | "amount" | "period";

export interface Company {
  companyId: string;
  status: CompanyStatus;
  /** Set when status is declined: Deed's reason, shown to the organisation. */
  declineReason?: string;
  creditTermsDays: number;
  /**
   * What the credit is held to: a limit and a period (both), a limit only (amount), or a period
   * only (period: no limit, orders go through while no invoice is past its due date).
   * Missing from an older ERP, which means both.
   */
  creditBasis?: CreditBasis;
  /** Whether Deed has granted credit. Missing from an older ERP: then a limit above 0 means credit. */
  hasCredit?: boolean;
  /** 0 until Deed grants a credit line, and 0 for credit by period only (see creditBasis). */
  creditLimit: number;
  /** Unpaid invoices plus credit orders Deed has confirmed but not invoiced yet. */
  creditUsed: number;
  /** The part of creditUsed that is ordered and not invoiced yet (0 from an older ERP). */
  creditOrdered?: number;
  overdue: number;
  paidOrders: number;
  creditApplication?: CreditApplication | null;
}

/** Where to pay an upfront order's proforma invoice. */
export interface PayInstructions {
  proforma: string;
  amount: number;
  paybill: string;
  account: string;
  bankName?: string;
  bankAccount?: string;
  payBy: string;
}

/** A company with no credit pays each order upfront. Credit by period only has no limit, so the limit alone can't say. */
export const paysUpfront = (c: Pick<Company, "creditLimit" | "hasCredit">) => (c.hasCredit === undefined ? c.creditLimit <= 0 : !c.hasCredit);

const basisOf = (c: Pick<Company, "creditBasis">): CreditBasis => (c.creditBasis === "amount" || c.creditBasis === "period" ? c.creditBasis : "both");
/** Is this company's credit held to a limit? Not when it is by period only. */
export const creditHasLimit = (c: Pick<Company, "creditBasis">) => basisOf(c) !== "period";
/** Does an invoice past its due date stop new credit orders? Not when credit is by limit only. */
export const creditHasPeriod = (c: Pick<Company, "creditBasis">) => basisOf(c) !== "amount";

/**
 * Would an order of this total go straight through on credit, or wait for Deed's finance team?
 * `hold` says why it waits; `available` is null when there is no limit.
 */
export function creditFor(c: Pick<Company, "creditBasis" | "creditLimit" | "creditUsed" | "overdue">, total: number): { within: boolean; available: number | null; shortfall: number; hold: "over_limit" | "overdue" | null } {
  const available = creditHasLimit(c) ? c.creditLimit - c.creditUsed : null;
  const shortfall = available === null ? 0 : Math.max(0, total - available);
  const hold = shortfall > 0 ? "over_limit" : creditHasPeriod(c) && c.overdue > 0 ? "overdue" : null;
  return { within: hold === null, available, shortfall, hold };
}
export interface Quotation {
  number: string;
  forText: string;
  validTo: string;
  total: number | null;
  status: "ready" | "revised" | "accepted" | "expired" | "rfq";
  portalPath: string;
}
export type OrderStatus = "awaiting_quote" | "awaiting_payment" | "awaiting_credit_approval" | "preparing" | "delivered" | "partly_delivered" | "expired" | "cancelled";
export interface BizOrder {
  orderNumber: string;
  lpo: string | null;
  items: string;
  total: number;
  delivery: string;
  /**
   * awaiting_quote: upfront, but Deed hasn't issued the proforma yet (sales are checking the
   * prices); nothing to pay. awaiting_payment: the ERP issued the proforma; only now can it be
   * paid. expired: the proforma's pay-by date passed unpaid. cancelled: Deed cancelled it.
   */
  status: OrderStatus;
  /** Only on awaiting_payment: the proforma the ERP issued and where to pay it. */
  payment?: PayInstructions;
  evidence?: { note: string; signedBy: string; at: string; serials: string[] };
  invoice?: string;
  /** The latest signed LPO the company uploaded for this order. The copy is fetched with getLpoFile. */
  lpoFile?: { name: string; at: string; by: string };
}
export interface Invoice {
  number: string;
  date: string;
  due: string;
  total: number;
  /** What is still owed (older ERP releases leave it out: then the total). */
  balance?: number;
  status: "open" | "paid" | "overdue";
  /** KRA eTIMS: the control unit's invoice number, once the ERP sent the invoice to KRA. */
  etims?: { invoiceNumber: string; controlUnit: string | null };
}
export type InvoicePaymentStatus = "pending" | "booked" | "failed" | "cancelled" | "expired";
export interface InvoicePayment {
  paymentRef: string;
  invoiceNumber: string;
  amount: number;
  status: InvoicePaymentStatus;
  mpesaReceipt?: string;
  failureReason?: string;
}
/** What is still owed on an invoice. */
export const invoiceBalance = (i: Pick<Invoice, "total" | "balance" | "status">) => (i.status === "paid" ? 0 : (i.balance ?? i.total));
export interface Device {
  serialMasked: string;
  serialRef: string;
  model: string;
  /** Sent by older ERPs; never shown or kept: who uses a machine is the company's own business. */
  user?: string;
  warranty: { status: "active" | "expired" | "manufacturer"; daysLeft?: number };
  status: string;
  /** A repair is already asked for or under way: the portal doesn't offer the device for another. */
  inRepair?: boolean;
}

/** An ERP error, with the reason it gave when it refused (409/422). */
export class ErpRefusal extends ErpCommerceError {
  constructor(
    message: string,
    status: number,
    readonly reason: string | null,
  ) {
    super(message, status);
  }
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const once = () =>
    fetch(`${base}/api/public/v1/commerce${path}`, {
      method,
      headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  // A read that hit a dropped connection or a gateway hiccup gets one more try; a timeout or a write does not.
  const retryable = (e: unknown) => method === "GET" && (e as Error)?.name !== "TimeoutError";
  let res = await once().catch(async (e) => {
    if (!retryable(e)) throw new ErpCommerceError(`ERP request failed: ${method} ${path} (${(e as Error).message})`);
    await new Promise((r) => setTimeout(r, 400));
    return once().catch((e2) => {
      throw new ErpCommerceError(`ERP request failed: ${method} ${path} (${(e2 as Error).message})`);
    });
  });
  if (method === "GET" && [502, 503, 504].includes(res.status)) {
    await new Promise((r) => setTimeout(r, 400));
    res = await once().catch((e) => {
      throw new ErpCommerceError(`ERP request failed: ${method} ${path} (${(e as Error).message})`);
    });
  }
  if (!res.ok) {
    // The ERP's own words for a refusal (409/422), for the person to read.
    const why = res.status === 409 || res.status === 422 ? await res.json().then((j: { error?: unknown }) => (typeof j?.error === "string" ? j.error : null)).catch(() => null) : null;
    throw new ErpRefusal(`ERP returned ${res.status} for ${method} ${path}`, res.status, why);
  }
  const json = await res.json();
  return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
}

/**
 * An ERP read on a portal page that should still render when the ERP is slow or
 * down: a timeout, a network error or a 5xx gives the fallback and records what
 * was missed, so the page says so instead of crashing. Other errors still throw.
 *
 *   const erp = erpReads();
 *   const company = await erp.read("company", getCompany(id), null);
 *   if (erp.failed.length) …
 */
export function erpReads() {
  const failed: string[] = [];
  const read = <T, F = T>(what: string, p: Promise<T>, fallback: F): Promise<T | F> =>
    p.catch((e) => {
      if (!(e instanceof ErpCommerceError) || (e.status !== undefined && e.status < 500)) throw e;
      console.warn(`[business] ${what} unavailable from the ERP: ${e.message}`);
      failed.push(what);
      return fallback;
    });
  return { read, failed };
}

/**
 * GET a list the ERP may not serve yet. The ERP grows these endpoints one at a time
 * (see docs/erp-api-contract.md); until one exists it answers 404, and the portal
 * shows an empty list instead of an error page.
 */
const unserved = new Set<string>();
async function list<T>(path: string): Promise<T[]> {
  try {
    return await call<T[]>("GET", path);
  } catch (e) {
    if (e instanceof ErpCommerceError && e.status === 404) {
      const kind = path.split("/").pop() ?? path;
      if (!unserved.has(kind)) console.warn(`[business] the ERP doesn't serve ${kind} yet (404); showing an empty list`);
      unserved.add(kind);
      return [];
    }
    throw e;
  }
}

/** True when the ERP answered 404 for this kind of list (catalogue, budgets, …) in this server process. */
export const notServedYet = (kind: string) => !isMockMode() && unserved.has(kind);

/** An ERP write the ERP doesn't serve yet. */
export class NotServedError extends Error {}
async function write<T>(method: "POST", path: string, body?: unknown): Promise<T> {
  try {
    return await call<T>(method, path, body);
  } catch (e) {
    if (e instanceof ErpCommerceError && e.status === 404) throw new NotServedError(path);
    throw e;
  }
}

// ================================================================ mock company

interface MockBiz {
  orders: Map<string, BizOrder[]>;
  companies: Map<string, Company>;
  rfqs: Map<string, Quotation[]>;
  /** "companyId:quotationNumber" accepted on the portal. */
  accepted?: Set<string>;
  /** Test site: what has been paid on each invoice ("companyId:number"), and the prompts. */
  paid?: Map<string, number>;
  prompts?: Map<string, InvoicePayment & { companyId: string; polls: number; orderNumber?: string }>;
  /** Test site: bulk repair collections asked for on Devices. */
  repairRequests?: Map<string, CompanyRepairs["requests"]>;
  /** Test site: signed LPOs uploaded ("companyId:orderNumber"). */
  lpoFiles?: Map<string, { name: string; contentType: string; body: Buffer }>;
}
const g = globalThis as unknown as { __deedMockBiz?: MockBiz };
const mock: MockBiz = (g.__deedMockBiz ??= { orders: new Map(), companies: new Map(), rfqs: new Map() });
// Test-site pay details: obviously not real.
const MOCK_PAYBILL = "000000";
// Test-site stand-in for a company already in the ERP's contacts.
const MOCK_KNOWN_COMPANIES: Record<string, { companyId: string; name: string; registrationNumber: string | null; address: string | null }> = {
  P051111111K: { companyId: "co_known_kilimo", name: "Kilimo Fresh Limited", registrationNumber: "PVT-2019/88", address: "Kilimo House, Mombasa Road, Nairobi" },
};
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

function companyFor(id: string): Company {
  let c = mock.companies.get(id);
  if (!c) {
    c = { companyId: id, status: "active", creditTermsDays: 30, creditLimit: 1_500_000, creditUsed: 660_000, overdue: 0, paidOrders: 5 };
    mock.companies.set(id, c);
  }
  return c;
}

function sampleOrders(): BizOrder[] {
  return [
    { orderNumber: "DC-B-0398", lpo: "LPO-0377", items: "3 × UPS 1.5 kVA", total: 84000, delivery: "Signed K. Mwangi", status: "delivered", evidence: { note: "DN-2291", signedBy: "K. Mwangi", at: iso(-5), serials: ["AS••01", "AS••02", "AS••03"] }, invoice: "INV-2026-0874" },
    { orderNumber: "DC-B-0390", lpo: null, items: "Toner × 20", total: 112000, delivery: "14 of 20", status: "partly_delivered" },
  ];
}

// ================================================================ calls

export interface CompanyRegistration {
  name: string;
  kraPin: string;
  registrationNumber?: string;
  address?: string;
  contactName: string;
  contactTitle?: string;
  contactEmail: string;
  contactPhone: string;
}

/** POST /companies: the ERP links a company it already knows (same KRA PIN) and adds the person as its contact. */
export async function registerCompany(input: CompanyRegistration): Promise<{ companyId: string; matchedCompany?: boolean; matchedContact?: boolean }> {
  if (!isMockMode()) {
    try {
      return await call("POST", "/companies", input);
    } catch (e) {
      if (e instanceof ErpCommerceError && e.status === 409) throw new AlreadyRegisteredError("already_registered");
      throw e;
    }
  }
  const known = MOCK_KNOWN_COMPANIES[input.kraPin];
  const companyId = known?.companyId ?? `co_${randomBytes(5).toString("hex")}`;
  if (mock.companies.get(companyId)?.status === "active" || mock.companies.get(companyId)?.status === "pending_review") throw new AlreadyRegisteredError("already_registered");
  // A new organisation starts with no credit line and no order history: it pays upfront (/business).
  mock.companies.set(companyId, { companyId, status: "pending_review", creditTermsDays: 30, creditLimit: 0, creditUsed: 0, overdue: 0, paidOrders: 0, creditApplication: null });
  mock.orders.set(companyId, []);
  return { companyId, matchedCompany: Boolean(known), matchedContact: false };
}

/** GET /companies/lookup: what Deed has on file for a KRA PIN (as on a tax invoice), never contacts or credit. */
export async function lookupCompany(kraPin: string): Promise<CompanyLookup> {
  if (!isMockMode()) return call("GET", `/companies/lookup?kraPin=${encodeURIComponent(kraPin)}`);
  const known = MOCK_KNOWN_COMPANIES[kraPin.toUpperCase()];
  if (!known) return { found: false };
  const status = mock.companies.get(known.companyId)?.status;
  return { found: true, ...known, onPortal: status === "active" || status === "pending_review" };
}

/** POST /companies/{id}/contacts: someone joined the account, so the ERP has them as a contact of the company. */
export async function addCompanyContact(id: string, input: { name: string; email?: string; phone?: string; jobTitle?: string }): Promise<{ contactId: string; matched: boolean }> {
  if (!isMockMode()) return call("POST", `/companies/${encodeURIComponent(id)}/contacts`, input);
  return { contactId: `ct_${randomBytes(5).toString("hex")}`, matched: false };
}

/** After a decline, the organisation corrects its details and asks Deed to review again. */
export async function resubmitCompany(id: string, input: { name: string; kraPin: string; registrationNumber?: string }): Promise<void> {
  if (!isMockMode()) return call("POST", `/companies/${encodeURIComponent(id)}/resubmit`, input);
  const c = companyFor(id);
  c.status = "pending_review";
  c.declineReason = undefined;
}

export async function getCompany(id: string): Promise<Company> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}`);
  const c = companyFor(id);
  const own = mock.orders.get(id) ?? [];
  return { ...c, creditUsed: c.creditUsed + own.filter((o) => o.status !== "delivered").reduce((n, o) => n + o.total, 0) };
}

export async function getQuotations(id: string): Promise<Quotation[]> {
  if (!isMockMode()) return list(`/companies/${encodeURIComponent(id)}/quotations`);
  const accepted = (q: Quotation): Quotation => (mock.accepted?.has(`${id}:${q.number}`) ? { ...q, status: "accepted" } : q);
  if (isFreshMockCompany(id)) return (mock.rfqs.get(id) ?? []).map(accepted);
  return [
    { number: "Q-1182", forText: "12 × ThinkPad T14 + docks", validTo: iso(6), total: 568800, status: "ready", portalPath: "/quotes/Q-1182" },
    { number: "Q-1177", forText: "Office printer fleet (6)", validTo: iso(3), total: 284000, status: "revised", portalPath: "/quotes/Q-1177" },
    ...(mock.rfqs.get(id) ?? []),
  ].map((q) => accepted(q as Quotation));
}

export interface QuotationDetail extends Quotation {
  lines: { productId: string; name: string; quantity: number; unitPrice: number }[];
}

/** GET /companies/{id}/quotations/{number}: a quotation with its lines, to accept it through the approval route. */
export async function getQuotation(id: string, number: string): Promise<QuotationDetail | null> {
  if (!isMockMode()) {
    try {
      return await call<QuotationDetail>("GET", `/companies/${encodeURIComponent(id)}/quotations/${encodeURIComponent(number)}`);
    } catch (e) {
      if (e instanceof ErpCommerceError && e.status === 404) return null;
      throw e;
    }
  }
  const q = (await getQuotations(id)).find((x) => x.number === number);
  if (!q) return null;
  const total = q.total ?? 0;
  return { ...q, lines: [{ productId: "", name: q.forText, quantity: 1, unitPrice: total }] };
}

/**
 * Three ways to ask for a quotation (the ERP's createRfq):
 *  - `text` alone: something that isn't listed. Sales price it.
 *  - `lines` with kind "better_price": the picked items and quantities; sales see the lines ready-made.
 *  - `lines` with kind "list": a quotation at the store's own prices, issued at once (status ready).
 */
export interface RfqInput {
  /** What they need, or a note with the lines. */
  text: string;
  lines?: { productId: string; name: string; quantity: number; unitPrice: number }[];
  kind?: "list" | "better_price";
  /** The company wants VAT invoices: the ERP adds 16% on the lines. */
  vat?: boolean;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  deliverTo?: string;
  /** yyyy-mm-dd */
  neededBy?: string;
}

/** The ERP's daily limit on quotation requests from one company was reached. */
export class TooManyQuotationsError extends Error {}

/** A quotation request in the ERP's Sales → Quotations, with who to call, where it goes and by when. See RfqInput for the three kinds. */
export async function createRfq(id: string, input: RfqInput): Promise<Quotation> {
  const text = input.text;
  if (!isMockMode()) {
    try {
      return await write("POST", `/companies/${encodeURIComponent(id)}/rfqs`, input);
    } catch (e) {
      if (e instanceof ErpCommerceError && e.status === 429) throw new TooManyQuotationsError();
      throw e;
    }
  }
  const lines = input.lines ?? [];
  const forText = lines.length ? lines.map((l) => `${l.quantity > 1 ? `${l.quantity} × ` : ""}${l.name}`).join(", ").slice(0, 120) : text.slice(0, 80);
  const ready = input.kind === "list" && lines.length > 0;
  const q: Quotation = { number: `RFQ-${String(300 + Math.floor(Math.random() * 600))}`, forText, validTo: iso(ready ? 7 : 30), total: ready ? lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0) : null, status: ready ? "ready" : "rfq", portalPath: "/rfqs" };
  mock.rfqs.set(id, [q, ...(mock.rfqs.get(id) ?? [])]);
  return q;
}

export async function getOrders(id: string): Promise<BizOrder[]> {
  if (!isMockMode()) return list(`/companies/${encodeURIComponent(id)}/orders`);
  // Registered on this test site: only its own orders. The seeded demo company also shows samples.
  const own = mock.orders.get(id) ?? [];
  return isFreshMockCompany(id) ? own : [...own, ...sampleOrders()];
}

export interface OrderInput {
  requestNumber: string;
  costCentre: string;
  lines: { productId: string; name: string; quantity: number; unitPrice: number }[];
  total: number;
  deliverTo: string;
  lpo?: string;
  /** Accepting a quotation Deed sent: the ERP turns that quotation into the order, at its prices. */
  quotationNumber?: string;
  /** The company wants VAT invoices: 16% VAT, included in total. The ERP puts it on the order and its invoice. */
  vat?: { rate: number; amount: number };
  /** Who raised it: the ERP makes them the quotation's contact (their contact under the company). */
  requester?: { name: string; email: string; phone: string | null; jobTitle: string | null };
  /** Who gave the final approval, and when: in the quotation's notes for the audit trail. */
  approver?: { name: string; position: string | null; at: string };
  /** YYYY-MM-DD */
  neededBy?: string;
  reason?: string;
}

export interface PlacedOrder {
  erpOrderId: string;
  orderNumber: string;
  status: OrderStatus;
  /** Only when the ERP issued the proforma. */
  payment?: PayInstructions;
}

/**
 * POST /orders for an approved purchase request. On company credit the ERP re-confirms
 * credit. Upfront at the store's list prices (or accepting Deed's quotation) the ERP
 * issues the proforma at once and says where to pay it; at any other price sales check
 * it and send the proforma later (awaiting_quote). The portal never makes up a number.
 */
export async function createBusinessOrder(id: string, paymentMethod: "company_credit" | "upfront", input: OrderInput): Promise<PlacedOrder> {
  if (!isMockMode()) return placedOrder(paymentMethod, await write<Partial<PlacedOrder> & { erpOrderId: string; orderNumber: string }>("POST", "/orders", { paymentMethod, companyId: id, ...input }));
  const orderNumber = `DC-B-${String(400 + (mock.orders.get(id)?.length ?? 0) + Math.floor(Math.random() * 90)).padStart(4, "0")}`;
  const payment: PayInstructions | undefined =
    paymentMethod === "upfront"
      ? { proforma: `PF-${orderNumber.slice(5)}`, amount: input.total, paybill: MOCK_PAYBILL, account: orderNumber, bankName: "Test Bank", bankAccount: "0000000000", payBy: iso(7) }
      : undefined;
  const order: BizOrder = {
    orderNumber,
    lpo: input.lpo ?? null,
    items: `${input.lines.map((l) => `${l.quantity} × ${l.name.split(" · ")[0]}`).join(" + ")} [${input.costCentre}]`,
    total: input.total,
    delivery: input.deliverTo,
    status: payment ? "awaiting_payment" : "preparing",
    ...(payment ? { payment } : {}),
  };
  mock.orders.set(id, [order, ...(mock.orders.get(id) ?? [])]);
  if (input.quotationNumber) (mock.accepted ??= new Set()).add(`${id}:${input.quotationNumber}`);
  return { erpOrderId: `so_${randomBytes(5).toString("hex")}`, orderNumber, status: order.status, ...(payment ? { payment } : {}) };
}

/** What the ERP said about the order. Payment details only come with an issued proforma; an older ERP that sends no status is read from them. */
export function placedOrder(paymentMethod: "company_credit" | "upfront", o: Partial<PlacedOrder> & { erpOrderId: string; orderNumber: string }): PlacedOrder {
  const payment = o.payment?.proforma ? o.payment : undefined;
  const said: OrderStatus = o.status ?? (paymentMethod === "upfront" ? (payment ? "awaiting_payment" : "awaiting_quote") : "preparing");
  // "Pay" with no proforma to pay against is not payable: it waits for Deed.
  const status: OrderStatus = said === "awaiting_payment" && !payment ? "awaiting_quote" : said;
  return { erpOrderId: o.erpOrderId, orderNumber: o.orderNumber, status, ...(status === "awaiting_payment" && payment ? { payment } : {}) };
}

/** POST /companies/{id}/credit-applications: the company asks Deed for a credit line. */
/**
 * POST /companies/{id}/credit-applications: opens Deed's own credit application in the ERP.
 * The company completes the full form and uploads documents on the ERP page at formUrl.
 */
export async function applyForCredit(id: string, input: { requestedLimit: number; termsDays: 30 | 60; contactName: string; contactPhone: string; note?: string }): Promise<CreditApplication> {
  if (!isMockMode()) return call("POST", `/companies/${encodeURIComponent(id)}/credit-applications`, input);
  const c = companyFor(id);
  c.creditApplication = { reference: `CA/${new Date().getFullYear()}/${String(100 + Math.floor(Math.random() * 900))}`, status: "under_review", requestedLimit: input.requestedLimit, submittedAt: new Date().toISOString(), formUrl: "/erp-portal/credit", formStep: "to_fill" };
  return c.creditApplication;
}

export async function attachLpo(id: string, orderNumber: string, lpo: string): Promise<void> {
  if (!isMockMode()) {
    await write("POST", `/orders/${encodeURIComponent(orderNumber)}/lpo`, { companyId: id, lpo });
    return;
  }
  const o = (mock.orders.get(id) ?? []).find((x) => x.orderNumber === orderNumber);
  if (o) o.lpo = lpo;
}

/** The ERP refused the LPO file (wrong kind, too big, unsafe content, too many copies): its reason is for the person uploading. */
export class LpoRefusedError extends Error {}

/**
 * POST /orders/{orderNumber}/lpo with the signed LPO itself. The ERP checks the
 * file again, keeps it with the order's attachments and sets the LPO number.
 */
export async function attachLpoFile(id: string, orderNumber: string, input: { lpo: string; by: string; file: { type: string; name: string; bytes: Buffer } }): Promise<{ name: string; at: string; by: string }> {
  if (isMockMode()) {
    const o = (mock.orders.get(id) ?? []).find((x) => x.orderNumber === orderNumber);
    const file = { name: `LPO-${input.lpo.replace(/[^A-Z0-9]+/gi, "-")}.${input.file.type === "application/pdf" ? "pdf" : input.file.type === "image/png" ? "png" : "jpg"}`, at: new Date().toISOString(), by: input.by };
    if (o) {
      o.lpo = input.lpo;
      o.lpoFile = file;
      (mock.lpoFiles ??= new Map()).set(`${id}:${orderNumber}`, { name: file.name, contentType: input.file.type, body: input.file.bytes });
    }
    return file;
  }
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const path = `/orders/${encodeURIComponent(orderNumber)}/lpo`;
  const res = await fetch(`${base}/api/public/v1/commerce${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ companyId: id, lpo: input.lpo, signed: true, by: input.by, file: { type: input.file.type, name: input.file.name, base64: input.file.bytes.toString("base64") } }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  }).catch((e) => {
    throw new ErpCommerceError(`ERP request failed: POST ${path} (${(e as Error).message})`);
  });
  const body = (await res.json().catch(() => null)) as { error?: string; file?: { name: string; at: string; by: string } } | null;
  if (res.status === 404) throw new NotServedError(path);
  if ([409, 413, 415, 422].includes(res.status)) throw new LpoRefusedError(body?.error || "The LPO wasn't accepted. Upload a plain scan or photo of the signed LPO.");
  if (!res.ok || !body?.file) throw new ErpCommerceError(`ERP returned ${res.status} for POST ${path}`, res.status);
  return body.file;
}

/** GET /orders/{orderNumber}/lpo: the latest signed LPO, or null when the order has none. Only ever a PDF, JPEG or PNG. */
export async function getLpoFile(id: string, orderNumber: string): Promise<{ filename: string; contentType: string; body: ArrayBuffer } | null> {
  if (isMockMode()) {
    const f = mock.lpoFiles?.get(`${id}:${orderNumber}`);
    return f ? { filename: f.name, contentType: f.contentType, body: new Uint8Array(f.body).buffer } : null;
  }
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const path = `/orders/${encodeURIComponent(orderNumber)}/lpo?companyId=${encodeURIComponent(id)}`;
  const res = await fetch(`${base}/api/public/v1/commerce${path}`, {
    headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}` },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch((e) => {
    throw new ErpCommerceError(`ERP request failed: GET ${path} (${(e as Error).message})`);
  });
  if (res.status === 404 || res.status === 405) return null;
  const contentType = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  // Whatever the ERP sends, only these three are ever passed on to a browser.
  if (!res.ok || !["application/pdf", "image/jpeg", "image/png"].includes(contentType)) throw new ErpCommerceError(`ERP returned ${res.status} for GET ${path}`, res.status);
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1];
  const ext = contentType === "application/pdf" ? "pdf" : contentType === "image/png" ? "png" : "jpg";
  return { filename: name && /^[\w.\-]+$/.test(name) ? name : `LPO-${orderNumber.replace(/[^\w-]+/g, "-")}.${ext}`, contentType, body: await res.arrayBuffer() };
}

export async function getInvoices(id: string): Promise<Invoice[]> {
  if (!isMockMode()) return list(`/companies/${encodeURIComponent(id)}/invoices`);
  if (isFreshMockCompany(id)) return [];
  const rows: Invoice[] = [
    { number: "INV-2026-0901", date: iso(-11), due: iso(19), total: 284000, status: "open" },
    { number: "INV-2026-0874", date: iso(-25), due: iso(5), total: 376000, status: "open" },
    { number: "INV-2026-0811", date: iso(-48), due: iso(-18), total: 112000, status: "paid" },
  ];
  return rows.map((r) => {
    const paid = r.status === "paid" ? r.total : (mock.paid?.get(`${id}:${r.number}`) ?? 0);
    const balance = Math.max(0, r.total - paid);
    return { ...r, balance, status: balance === 0 ? "paid" : r.status };
  });
}

/**
 * Pay an upfront order (its proforma) by M-Pesa, in full: when it is paid the
 * ERP issues the order's invoice, books the payment and confirms the order.
 * Poll invoicePaymentStatus with the paymentRef, as for an invoice.
 */
export async function payOrderByMpesa(id: string, orderNumber: string, phone: string): Promise<{ paymentRef: string; amount: number; invoiceNumber: string }> {
  if (!isMockMode()) return write("POST", `/companies/${encodeURIComponent(id)}/orders/${encodeURIComponent(orderNumber)}/mpesa`, { phone });
  const o = (mock.orders.get(id) ?? []).find((x) => x.orderNumber === orderNumber && x.status === "awaiting_payment");
  if (!o?.payment) throw new ErpRefusal("Not awaiting payment", 409, "This order isn't waiting for payment.");
  const paymentRef = `PAY-${randomBytes(4).toString("hex").toUpperCase()}`;
  const invoiceNumber = `INV-T-${o.orderNumber.slice(-4)}`;
  (mock.prompts ??= new Map()).set(paymentRef, { paymentRef, invoiceNumber, amount: o.payment.amount, status: "pending", companyId: id, polls: 0, orderNumber });
  return { paymentRef, amount: o.payment.amount, invoiceNumber };
}

/**
 * GET /companies/{id}/invoices/{number}/pdf: the tax invoice as the ERP prints it.
 * Null when the ERP doesn't know it (or, on a test site, there is no ERP to print it).
 */
export async function getInvoicePdf(id: string, invoiceNumber: string): Promise<{ filename: string; body: ArrayBuffer } | null> {
  if (isMockMode()) return null;
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const path = `/companies/${encodeURIComponent(id)}/invoices/${encodeURIComponent(invoiceNumber)}/pdf`;
  const res = await fetch(`${base}/api/public/v1/commerce${path}`, {
    headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/pdf" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch((e) => {
    throw new ErpCommerceError(`ERP request failed: GET ${path} (${(e as Error).message})`);
  });
  if (res.status === 404) return null;
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("pdf")) throw new ErpCommerceError(`ERP returned ${res.status} for GET ${path}`, res.status);
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1];
  return { filename: name && /^[\w.\-]+$/.test(name) ? name : `Invoice-${invoiceNumber.replace(/[^\w-]+/g, "-")}.pdf`, body: await res.arrayBuffer() };
}

/**
 * Pay an open invoice by M-Pesa: the ERP sends the prompt to `phone` (the account
 * is the invoice number). Leave out `amount` to pay the balance. Then ask
 * invoicePaymentStatus until it is no longer pending.
 */
export async function payInvoiceByMpesa(id: string, invoiceNumber: string, phone: string, amount?: number): Promise<{ paymentRef: string; amount: number }> {
  if (!isMockMode()) return write("POST", `/companies/${encodeURIComponent(id)}/invoices/${encodeURIComponent(invoiceNumber)}/mpesa`, { phone, ...(amount ? { amount } : {}) });
  const inv = (await getInvoices(id)).find((i) => i.number === invoiceNumber);
  if (!inv || inv.status === "paid") throw new ErpRefusal("This invoice is already paid.", 409, "This invoice is already paid.");
  const balance = invoiceBalance(inv);
  const take = Math.round(amount ?? balance);
  if (take < 10 || take > balance) throw new ErpRefusal("amount", 422, take < 10 ? "Pay at least KES 10." : `The balance on this invoice is KES ${balance.toLocaleString("en-KE")}.`);
  const paymentRef = `PAY-MOCK${Date.now().toString(36).toUpperCase()}`;
  (mock.prompts ??= new Map()).set(paymentRef, { paymentRef, invoiceNumber, amount: take, status: "pending", companyId: id, polls: 0 });
  return { paymentRef, amount: take };
}

/** Where an invoice prompt stands. Asking settles it in the ERP (a paid one is booked against the invoice). */
export async function invoicePaymentStatus(id: string, paymentRef: string): Promise<InvoicePayment | null> {
  if (!isMockMode()) {
    try {
      return await call<InvoicePayment>("GET", `/companies/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentRef)}`);
    } catch (e) {
      if (e instanceof ErpCommerceError && e.status === 404) return null;
      throw e;
    }
  }
  const p = mock.prompts?.get(paymentRef);
  if (!p || p.companyId !== id) return null;
  // Test site: the phone "answers" on the third check; a number ending 000 cancels.
  if (p.status === "pending" && ++p.polls >= 3) {
    p.status = "booked";
    p.mpesaReceipt = `TEST${paymentRef.slice(-6)}`;
    if (p.orderNumber) mockMarkPaid(id, p.orderNumber);
    else {
      const key = `${id}:${p.invoiceNumber}`;
      (mock.paid ??= new Map()).set(key, (mock.paid.get(key) ?? 0) + p.amount);
    }
  }
  const { companyId: _c, polls: _p, orderNumber: _o, ...out } = p;
  return out;
}

/** Who gets invoices, quotations, order updates and the monthly statement by email (up to five; none: the company email). */
export async function setDocumentEmails(id: string, emails: string[]): Promise<void> {
  if (!isMockMode()) await write("POST", `/companies/${encodeURIComponent(id)}/document-emails`, { emails });
}

export async function getDevices(id: string): Promise<Device[]> {
  if (!isMockMode()) return list(`/companies/${encodeURIComponent(id)}/devices`);
  if (isFreshMockCompany(id)) return [];
  return [
    { serialMasked: "5CG•••7F2", serialRef: "dev-1", model: "EliteBook 840 G8", user: "J. Kamau", warranty: { status: "active", daysLeft: 124 }, status: "In use" },
    { serialMasked: "PF2•••A91", serialRef: "dev-2", model: "ThinkPad T14", user: "M. Wairimu", warranty: { status: "active", daysLeft: 160 }, status: "Screen flicker" },
    { serialMasked: "PF2•••B07", serialRef: "dev-3", model: "ThinkPad T14", user: "Unassigned", warranty: { status: "expired" }, status: "Spare" },
    { serialMasked: "CN0•••33K", serialRef: "dev-4", model: "Dell 24 monitor", user: "Reception", warranty: { status: "manufacturer" }, status: "In use" },
  ];
}

/** One repair request for several devices; the workshop calls `contact` to arrange one collection. */
export interface CompanyRepairs {
  /** The workshop's jobs for the company's devices, newest first. */
  jobs: Repair[];
  /** Collection requests from Devices that the workshop hasn't closed yet. */
  requests: { number: string; subject: string; state: "open" | "answered"; at: string }[];
}

/** GET /companies/{id}/repairs: the company's repairs, read live (never stored here). */
export async function getCompanyRepairs(id: string): Promise<CompanyRepairs> {
  if (!isMockMode()) {
    try {
      const r = await call<Partial<CompanyRepairs>>("GET", `/companies/${encodeURIComponent(id)}/repairs`);
      return { jobs: (Array.isArray(r?.jobs) ? r.jobs : []).filter((j) => j && typeof j.number === "string" && isRepairState(j.state)), requests: Array.isArray(r?.requests) ? r.requests : [] };
    } catch (e) {
      // An ERP that only takes bookings (POST) answers 404 or 405 for the list.
      if (e instanceof ErpCommerceError && (e.status === 404 || e.status === 405)) return { jobs: [], requests: [] };
      throw e;
    }
  }
  if (isFreshMockCompany(id)) return { jobs: [], requests: (mock.repairRequests ??= new Map()).get(id) ?? [] };
  return {
    jobs: [
      { repairId: "rp1", number: "REP-2026-00412", device: "HP EliteBook 840 G8", serialMasked: "5CG•••7Q", reported: "Won't charge", state: "quote_ready", quote: 6500, updatedAt: iso(-1) },
      { repairId: "rp2", number: "REP-2026-00398", device: "Lenovo ThinkPad T14", serialMasked: "PF2•••K1", reported: "Cracked screen", state: "in_repair", quote: 14200, updatedAt: iso(-3) },
      { repairId: "rp3", number: "REP-2026-00301", device: "Dell Latitude 5490", serialMasked: "8XL•••22", state: "collected", quote: 3500, updatedAt: iso(-30) },
    ],
    requests: (mock.repairRequests ??= new Map()).get(id) ?? [],
  };
}

export async function bookBulkRepair(id: string, serialRefs: string[], note: string, contact: { name: string; phone: string }): Promise<{ repairRef: string }> {
  if (!isMockMode()) return write("POST", `/companies/${encodeURIComponent(id)}/repairs`, { serials: serialRefs, note, contactName: contact.name, contactPhone: contact.phone });
  const repairRef = `T-${String(1000 + Math.floor(Math.random() * 9000))}`;
  (mock.repairRequests ??= new Map()).set(id, [{ number: repairRef, subject: `Bulk repair: ${serialRefs.length} ${serialRefs.length === 1 ? "device" : "devices"}`, state: "open", at: new Date().toISOString() }, ...((mock.repairRequests ??= new Map()).get(id) ?? [])]);
  return { repairRef };
}

function isFreshMockCompany(id: string) {
  return mock.companies.get(id)?.creditApplication !== undefined;
}

function mockOnly() {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock only");
}

/** Test sites only: Deed reviews a registration. */
export function mockReviewCompany(id: string, decision: "active" | "declined", reason?: string) {
  mockOnly();
  const c = companyFor(id);
  c.status = decision;
  c.declineReason = decision === "declined" ? reason : undefined;
}

/** Test sites only: the upfront payment for an order reaches Deed. */
export function mockMarkPaid(id: string, orderNumber: string) {
  mockOnly();
  const o = (mock.orders.get(id) ?? []).find((x) => x.orderNumber === orderNumber);
  if (!o || o.status !== "awaiting_payment") return;
  o.status = "preparing";
  delete o.payment;
  companyFor(id).paidOrders += 1;
}

/** Test sites only: Deed decides a credit application. */
export function mockDecideCredit(id: string, approve: boolean) {
  mockOnly();
  const c = companyFor(id);
  if (!c.creditApplication) return;
  c.creditApplication = { ...c.creditApplication, formUrl: undefined, formStep: undefined, status: approve ? "approved" : "declined", note: approve ? undefined : "Not this time. We'll look again after three more paid orders." };
  if (approve) c.creditLimit = c.creditApplication.requestedLimit;
}
