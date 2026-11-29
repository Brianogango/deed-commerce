import "server-only";

import { randomBytes } from "node:crypto";

import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";

/**
 * Business portal data from the ERP (A4). Figures come from the ERP: credit from
 * the client company's limit and open invoices, devices from serials sold to the
 * organisation, quotations from ERP sales, contract prices from the agreed
 * catalogue. The portal never edits them.
 *
 * Endpoints to agree (none are in the §11 list yet):
 *   POST /companies                         register or link a client company (pending review)
 *   GET  /companies/{id}                    status, credit limit, used, overdue, terms
 *   GET  /companies/{id}/catalogue          contract prices
 *   GET  /companies/{id}/budgets            budgets by cost centre
 *   GET  /companies/{id}/quotations         quotations and RFQs
 *   POST /companies/{id}/rfqs               off-catalogue request → quotation
 *   GET  /companies/{id}/orders             orders, LPOs and delivery evidence
 *   POST /orders/{id}/lpo                   attach an LPO number
 *   GET  /companies/{id}/invoices           statement
 *   GET  /companies/{id}/devices            serials sold to the organisation
 *   POST /companies/{id}/repairs            one repair request for several serials
 *   POST /orders (paymentMethod: company_credit) — the ERP re-confirms credit
 */

export interface Company {
  companyId: string;
  status: "pending_review" | "active";
  creditTermsDays: number;
  creditLimit: number;
  creditUsed: number;
  overdue: number;
  paidOrders: number;
}
export interface CatalogueItem {
  productId: string;
  name: string;
  category: string;
  listPrice: number;
  contractPrice: number;
  validTo: string;
}
export interface Budget {
  costCentre: string;
  department: string;
  budget: number;
  spent: number;
}
export interface Quotation {
  number: string;
  forText: string;
  validTo: string;
  total: number | null;
  status: "ready" | "revised" | "accepted" | "expired" | "rfq";
  portalPath: string;
}
export interface BizOrder {
  orderNumber: string;
  lpo: string | null;
  items: string;
  total: number;
  delivery: string;
  status: "awaiting_credit_approval" | "preparing" | "delivered" | "partly_delivered";
  evidence?: { note: string; signedBy: string; at: string; serials: string[] };
  invoice?: string;
}
export interface Invoice {
  number: string;
  date: string;
  due: string;
  total: number;
  status: "open" | "paid" | "overdue";
}
export interface Device {
  serialMasked: string;
  serialRef: string;
  model: string;
  user: string;
  warranty: { status: "active" | "expired" | "manufacturer"; daysLeft?: number };
  status: string;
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

// ================================================================ mock company

interface MockBiz {
  orders: Map<string, BizOrder[]>;
  companies: Map<string, Company>;
  rfqs: Map<string, Quotation[]>;
}
const g = globalThis as unknown as { __deedMockBiz?: MockBiz };
const mock: MockBiz = (g.__deedMockBiz ??= { orders: new Map(), companies: new Map(), rfqs: new Map() });
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const CATALOGUE: CatalogueItem[] = [
  { productId: "r-t14g1-x8p", name: "ThinkPad T14 · i5 · 16 GB · Grade A", category: "Laptops", listPrice: 41000, contractPrice: 37500, validTo: "2027-03-31" },
  { productId: "r-830g8-9qd", name: "EliteBook 840 G8 · i5 · 16 GB · Grade A", category: "Laptops", listPrice: 42000, contractPrice: 39000, validTo: "2027-03-31" },
  { productId: "p-hp-250-g9", name: "HP 250 G9 · i5 · 8 GB · new", category: "Laptops", listPrice: 39500, contractPrice: 37900, validTo: "2027-03-31" },
  { productId: "p-dell-p2422h", name: "Dell P2422H 24\" monitor", category: "Monitors", listPrice: 27500, contractPrice: 25900, validTo: "2027-03-31" },
  { productId: "acc-usbc-dock", name: "USB-C dock", category: "Accessories", listPrice: 9200, contractPrice: 8400, validTo: "2027-03-31" },
  { productId: "acc-sleeve-14", name: "Laptop sleeve 14\"", category: "Accessories", listPrice: 1800, contractPrice: 1500, validTo: "2027-03-31" },
  { productId: "v-hp-m404dw", name: "HP LaserJet Pro M404dw", category: "Printing", listPrice: 46800, contractPrice: 44500, validTo: "2027-03-31" },
  { productId: "p-epson-103-black", name: "Epson 103 black ink", category: "Printing", listPrice: 1200, contractPrice: 1050, validTo: "2027-03-31" },
];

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

export async function registerCompany(input: { name: string; kraPin: string; registrationNumber?: string; contactEmail: string; contactPhone: string }): Promise<{ companyId: string }> {
  if (!isMockMode()) return call("POST", "/companies", input);
  const companyId = `co_${randomBytes(5).toString("hex")}`;
  mock.companies.set(companyId, { ...companyFor(companyId), status: "pending_review" });
  return { companyId };
}

export async function getCompany(id: string): Promise<Company> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}`);
  const c = companyFor(id);
  const own = mock.orders.get(id) ?? [];
  return { ...c, creditUsed: c.creditUsed + own.filter((o) => o.status !== "delivered").reduce((n, o) => n + o.total, 0) };
}

export async function getCatalogue(id: string): Promise<CatalogueItem[]> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}/catalogue`);
  return CATALOGUE;
}

export async function getBudgets(id: string): Promise<Budget[]> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}/budgets`);
  const spentBy = (cc: string) => (mock.orders.get(id) ?? []).filter((o) => o.items.includes(`[${cc}]`)).reduce((n, o) => n + o.total, 0);
  return [
    { costCentre: "FIN-01", department: "Finance", budget: 1_200_000, spent: 864_000 + spentBy("FIN-01") },
    { costCentre: "ICT-01", department: "ICT", budget: 2_500_000, spent: 1_450_000 + spentBy("ICT-01") },
    { costCentre: "PRJ-01", department: "Projects", budget: 800_000, spent: 728_000 + spentBy("PRJ-01") },
    { costCentre: "HR-01", department: "HR", budget: 400_000, spent: 96_000 + spentBy("HR-01") },
  ];
}

export async function getQuotations(id: string): Promise<Quotation[]> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}/quotations`);
  return [
    { number: "Q-1182", forText: "12 × ThinkPad T14 + docks", validTo: iso(6), total: 568800, status: "ready", portalPath: "/quotes/Q-1182" },
    { number: "Q-1177", forText: "Office printer fleet (6)", validTo: iso(3), total: 284000, status: "revised", portalPath: "/quotes/Q-1177" },
    ...(mock.rfqs.get(id) ?? []),
  ];
}

export async function createRfq(id: string, text: string): Promise<Quotation> {
  if (!isMockMode()) return call("POST", `/companies/${encodeURIComponent(id)}/rfqs`, { text });
  const q: Quotation = { number: `RFQ-${String(300 + Math.floor(Math.random() * 600))}`, forText: text.slice(0, 80), validTo: iso(2), total: null, status: "rfq", portalPath: "/rfqs" };
  mock.rfqs.set(id, [q, ...(mock.rfqs.get(id) ?? [])]);
  return q;
}

export async function getOrders(id: string): Promise<BizOrder[]> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}/orders`);
  return [...(mock.orders.get(id) ?? []), ...sampleOrders()];
}

/** POST /orders on company credit. The ERP re-confirms credit when it receives the order. */
export async function createCreditOrder(id: string, input: { requestNumber: string; costCentre: string; lines: { productId: string; name: string; quantity: number; unitPrice: number }[]; total: number; deliverTo: string; lpo?: string }): Promise<{ erpOrderId: string; orderNumber: string }> {
  if (!isMockMode()) return call("POST", "/orders", { paymentMethod: "company_credit", companyId: id, ...input });
  const orderNumber = `DC-B-${String(400 + (mock.orders.get(id)?.length ?? 0) + Math.floor(Math.random() * 90)).padStart(4, "0")}`;
  const order: BizOrder = {
    orderNumber,
    lpo: input.lpo ?? null,
    items: `${input.lines.map((l) => `${l.quantity} × ${l.name.split(" · ")[0]}`).join(" + ")} [${input.costCentre}]`,
    total: input.total,
    delivery: input.deliverTo,
    status: "preparing",
  };
  mock.orders.set(id, [order, ...(mock.orders.get(id) ?? [])]);
  return { erpOrderId: `so_${randomBytes(5).toString("hex")}`, orderNumber };
}

export async function attachLpo(id: string, orderNumber: string, lpo: string): Promise<void> {
  if (!isMockMode()) return call("POST", `/orders/${encodeURIComponent(orderNumber)}/lpo`, { lpo });
  const o = (mock.orders.get(id) ?? []).find((x) => x.orderNumber === orderNumber);
  if (o) o.lpo = lpo;
}

export async function getInvoices(id: string): Promise<Invoice[]> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}/invoices`);
  return [
    { number: "INV-2026-0901", date: iso(-11), due: iso(19), total: 284000, status: "open" },
    { number: "INV-2026-0874", date: iso(-25), due: iso(5), total: 376000, status: "open" },
    { number: "INV-2026-0811", date: iso(-48), due: iso(-18), total: 112000, status: "paid" },
  ];
}

export async function getDevices(id: string): Promise<Device[]> {
  if (!isMockMode()) return call("GET", `/companies/${encodeURIComponent(id)}/devices`);
  return [
    { serialMasked: "5CG•••7F2", serialRef: "dev-1", model: "EliteBook 840 G8", user: "J. Kamau", warranty: { status: "active", daysLeft: 124 }, status: "In use" },
    { serialMasked: "PF2•••A91", serialRef: "dev-2", model: "ThinkPad T14", user: "M. Wairimu", warranty: { status: "active", daysLeft: 160 }, status: "Screen flicker" },
    { serialMasked: "PF2•••B07", serialRef: "dev-3", model: "ThinkPad T14", user: "Unassigned", warranty: { status: "expired" }, status: "Spare" },
    { serialMasked: "CN0•••33K", serialRef: "dev-4", model: "Dell 24 monitor", user: "Reception", warranty: { status: "manufacturer" }, status: "In use" },
  ];
}

export async function bookBulkRepair(id: string, serialRefs: string[], note: string): Promise<{ repairRef: string }> {
  if (!isMockMode()) return call("POST", `/companies/${encodeURIComponent(id)}/repairs`, { serials: serialRefs, note });
  return { repairRef: `REP-${new Date().getFullYear()}-${String(100 + Math.floor(Math.random() * 900)).padStart(5, "0")}` };
}

/** Test sites only: Deed reviews and approves a registration. */
export function mockApproveCompany(id: string) {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock only");
  const c = companyFor(id);
  c.status = "active";
}
