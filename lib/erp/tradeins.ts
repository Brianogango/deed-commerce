import "server-only";

import { randomBytes } from "node:crypto";

import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";

/**
 * Trade-in (A1.15). Booking creates a draft buy-back in the ERP (After-sales ›
 * Buy-backs) with the customer, device, condition and indicative price. The
 * technician inspects and approves in the ERP; settlement is the ERP's (store
 * credit or an M-Pesa payout).
 *
 * ERP endpoints (§11 lists POST /trade-ins and GET /trade-ins/{id}; to agree):
 *   GET  /trade-ins/lookup?serial=  device sold by Deed with this serial
 *   POST /trade-ins/quote           indicative price for a device and condition
 *   POST /trade-ins                 book the inspection (draft buy-back)
 *   GET  /trade-ins/{id}            state and the inspected offer
 *   POST /trade-ins/{id}/accept     { settlement } or /decline
 */

export type TradeInCondition = "good" | "fair" | "poor";

export interface Device {
  brand: string;
  model: string;
  processor?: string;
  memory?: string;
  storage?: string;
  soldByDeed?: string;
}

export interface Answers {
  condition: TradeInCondition;
  powersOn: boolean;
  charger: boolean;
}

export interface Quote {
  /** M-Pesa payout, KES. */
  indicative: number;
  /** As Deed store credit (the design offers +10%). */
  storeCredit: number;
}

export interface TradeInStatus {
  state: "booked" | "inspected" | "accepted" | "declined" | "settled";
  offerPrice?: number;
  storeCreditOffer?: number;
  note?: string;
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

// ---------------------------------------------------------------- mock pricing

/** Sample base values for a good, working, charger-included machine (KES). */
const BASE: [RegExp, number][] = [
  [/t14|elitebook 8[34]0 g[78]|latitude 7[34]/i, 16000],
  [/t4[89]0|elitebook 8[34]0 g[56]|latitude 7[24]90|probook 450 g[5-8]/i, 11000],
  [/t4[67]0|probook 450 g[34]|latitude 5[45]90/i, 8200],
  [/macbook/i, 22000],
];
const CONDITION: Record<TradeInCondition, number> = { good: 1, fair: 0.82, poor: 0.45 };

export function mockQuote(device: Device, a: Answers): Quote {
  const base = BASE.find(([re]) => re.test(`${device.brand} ${device.model}`))?.[1] ?? 5000;
  let v = base * CONDITION[a.condition];
  if (!a.powersOn) v *= 0.35;
  if (!a.charger) v -= 800;
  if (/16/.test(device.memory ?? "")) v += 1200;
  const indicative = Math.max(500, Math.round(v / 100) * 100);
  return { indicative, storeCredit: Math.round((indicative * 1.1) / 100) * 100 };
}

// ---------------------------------------------------------------- calls

export async function lookupSerial(serial: string): Promise<Device | null> {
  const s = serial.trim().toUpperCase();
  if (s.length < 5) return null;
  if (!isMockMode()) return call<Device | null>("GET", `/trade-ins/lookup?serial=${encodeURIComponent(s)}`);
  // Sample: serials ending in K22 were sold by Deed as a ThinkPad T470.
  if (s.endsWith("K22")) return { brand: "Lenovo", model: "ThinkPad T470", processor: "Core i5", memory: "8 GB", storage: "256 GB", soldByDeed: "sold by Deed, Mar 2024" };
  return null;
}

export async function quote(device: Device, answers: Answers): Promise<Quote> {
  if (!isMockMode()) return call<Quote>("POST", "/trade-ins/quote", { device, answers });
  return mockQuote(device, answers);
}

export async function bookTradeIn(input: { customerPhone: string; customerName: string; device: Device; answers: Answers; photoUrls: string[]; settlement: "store_credit" | "mpesa"; indicative: number }): Promise<{ buyBackId: string; number: string }> {
  if (!isMockMode()) return call("POST", "/trade-ins", input);
  const buyBackId = `bb_${randomBytes(6).toString("hex")}`;
  mockTrade.set(buyBackId, { state: "booked", indicative: input.indicative, settlement: input.settlement, answers: input.answers });
  return { buyBackId, number: `TI-${String(400 + mockTrade.size + Math.floor(Math.random() * 500)).padStart(4, "0")}` };
}

export async function tradeInStatus(buyBackId: string): Promise<TradeInStatus | null> {
  if (!isMockMode()) return call<TradeInStatus | null>("GET", `/trade-ins/${encodeURIComponent(buyBackId)}`);
  const t = mockTrade.get(buyBackId);
  if (!t) return null;
  return { state: t.state, offerPrice: t.offer, storeCreditOffer: t.offer ? Math.round((t.offer * 1.1) / 100) * 100 : undefined, note: t.note };
}

export async function respondToOffer(buyBackId: string, accept: boolean, settlement: "store_credit" | "mpesa"): Promise<void> {
  if (!isMockMode()) {
    await call("POST", `/trade-ins/${encodeURIComponent(buyBackId)}/${accept ? "accept" : "decline"}`, { settlement });
    return;
  }
  const t = mockTrade.get(buyBackId);
  if (!t || t.state !== "inspected") return;
  t.state = accept ? "accepted" : "declined";
  t.settlement = settlement;
}

// ---------------------------------------------------------------- mock state

interface MockTrade {
  state: TradeInStatus["state"];
  indicative: number;
  offer?: number;
  settlement: "store_credit" | "mpesa";
  answers: Answers;
  note?: string;
}
const g = globalThis as unknown as { __deedMockTrade?: Map<string, MockTrade> };
const mockTrade = (g.__deedMockTrade ??= new Map());

/** Test sites only: the technician inspects (finding a small mark), or settlement completes. */
export function mockAdvanceTradeIn(buyBackId: string) {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock only");
  const t = mockTrade.get(buyBackId);
  if (!t) return;
  if (t.state === "booked") {
    t.state = "inspected";
    t.offer = Math.round((t.indicative * 0.95) / 100) * 100;
    t.note = "Inspected: works well; a deeper scratch on the lid than described.";
  } else if (t.state === "accepted") {
    t.state = "settled";
    t.note = t.settlement === "store_credit" ? "Store credit added to your account." : "Paid to your M-Pesa.";
  }
}
