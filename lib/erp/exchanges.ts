import "server-only";

import { randomBytes } from "node:crypto";

import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";

/**
 * Exchange a device (A3.12). The request creates a client exchange in the ERP
 * (After-sales › Exchanges) with the return line, the new line and the price
 * difference; staff approve and complete it there. Completing it returns the
 * old serial to stock, sells the new one, invoices any difference, cancels the
 * old e-warranty and issues a new one (warranty source "exchange"). A negative
 * difference becomes customer credit.
 *
 * ERP endpoints (to agree):
 *   POST /exchanges         { saleOrderId, customerPhone, returnLine, newLine, difference }
 *   GET  /exchanges/{id}    { state, note? }
 * Event: exchange.status_changed { exchange_id, state, note? }
 */

export type ExchangeState = "requested" | "approved" | "completed" | "declined" | "cancelled";

export interface ExchangeLine {
  productId: string;
  unitId?: string;
  name: string;
  unitPrice: number;
}

export interface CreateExchangeRequest {
  saleOrderId: string;
  storeOrderNumber: string;
  customerPhone: string;
  returnLine: ExchangeLine & { serialMasked?: string };
  newLine: ExchangeLine;
  /** New price minus the credit for the old item. Negative = customer credit. */
  difference: number;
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
  if (res.status === 404) return null as T;
  if (!res.ok) throw new ErpCommerceError(`ERP returned ${res.status} for ${method} ${path}`, res.status);
  const json = await res.json();
  return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
}

const STATES: ExchangeState[] = ["requested", "approved", "completed", "declined", "cancelled"];
export function isExchangeState(s: unknown): s is ExchangeState {
  return typeof s === "string" && (STATES as string[]).includes(s);
}

export async function createExchange(req: CreateExchangeRequest): Promise<{ exchangeId: string; number: string; state: ExchangeState }> {
  if (!isMockMode()) {
    const r = await call<{ exchangeId: string; number: string; state: ExchangeState }>("POST", "/exchanges", req);
    if (!r?.exchangeId || !r.number || !isExchangeState(r.state)) throw new ErpCommerceError("Unexpected reply from POST /exchanges");
    return r;
  }
  const exchangeId = `ex_${randomBytes(6).toString("hex")}`;
  mock.n += 1;
  mock.items.set(exchangeId, { state: "requested" });
  // Unique across restarts of the test server, as the ERP's own numbering is.
  return { exchangeId, number: `EXC-${String(Date.now()).slice(-6)}${mock.n}`, state: "requested" };
}

export async function getExchange(id: string): Promise<{ state: ExchangeState; note?: string } | null> {
  if (!isMockMode()) {
    const r = await call<{ state: unknown; note?: unknown } | null>("GET", `/exchanges/${encodeURIComponent(id)}`);
    if (!r || !isExchangeState(r.state)) return null;
    return { state: r.state, note: typeof r.note === "string" ? r.note.slice(0, 300) : undefined };
  }
  return mock.items.get(id) ?? null;
}

// ---------------------------------------------------------------- mock (test sites)

interface MockExchanges {
  n: number;
  items: Map<string, { state: ExchangeState; note?: string }>;
}
const g = globalThis as unknown as { __deedMockExchanges?: MockExchanges };
const mock: MockExchanges = (g.__deedMockExchanges ??= { n: 0, items: new Map() });

/** Test sites only: staff approve, then complete, as they would in the ERP. */
export function mockAdvanceExchange(id: string, decline = false): { state: ExchangeState; note?: string } | null {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
  const x = mock.items.get(id);
  if (!x) return null;
  if (decline && x.state === "requested") Object.assign(x, { state: "declined", note: "The laptop has marks from use, so it can't be exchanged. You can return it for repair under warranty." });
  else if (x.state === "requested") Object.assign(x, { state: "approved", note: undefined });
  else if (x.state === "approved") Object.assign(x, { state: "completed" });
  return { ...x };
}
