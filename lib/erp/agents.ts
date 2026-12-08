import "server-only";

import { erpCall, erpCallOrRefusal, plainText } from "./call";
import { ErpCommerceError } from "./commerce";

/**
 * Deed Xpress agents on a live site: the ERP holds the agent, their point, the
 * parcels, the collection code and the commission ledger. The store only shows
 * them. Shapes as the Deed ERP sends them today
 * (deed-erp: app/api/public/v1/commerce/agents*, parcels/scan, orders/[id]/handover,
 * orders/[id]/collection-code; lib/commerce/agents.server.ts).
 */

export interface ErpAgent {
  agentId: string;
  name: string;
  firstName: string;
  /** null until staff give the agent a point. */
  pointId: string | null;
  pointName: string | null;
  pointAddress: string | null;
  /** The point is complete and switched on, so customers can choose it. */
  approved: boolean;
  joinedAt: string;
}

export interface ErpParcel {
  orderId: string;
  orderNumber: string;
  customerShortName: string;
  items: string;
  serialMasked?: string;
  stage: "expected" | "ready";
  paid: boolean;
  collectBy?: string;
}

export type ErpEarningStatus = "pending" | "due" | "paid" | "held" | "cancelled";
export interface ErpEarningLine {
  ref: string;
  kind: "sale" | "handover" | "referral" | "other";
  orderNumber?: string;
  kes: number;
  status: ErpEarningStatus;
  at: string;
  note?: string;
}
export interface ErpEarnings {
  lines: ErpEarningLine[];
  payouts: { ref: string; at: string; gross: number; net: number }[];
  totals: { pending: number; due: number; held: number; paid: number };
}

const str = (v: unknown, max = 200) => plainText(v, max) ?? "";
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : undefined);
const STATUSES: ErpEarningStatus[] = ["pending", "due", "paid", "held", "cancelled"];
const KINDS: ErpEarningLine["kind"][] = ["sale", "handover", "referral", "other"];

/** GET /agents?phone=: the agent signed in on the store, or null when the number is no agent's. */
export async function erpAgentByPhone(phone: string): Promise<ErpAgent | null> {
  const r = await erpCall<Record<string, unknown> | null>("GET", `/agents?phone=${encodeURIComponent(phone)}`);
  if (!r) return null;
  const agentId = str(r.agentId, 80);
  if (!agentId) throw new ErpCommerceError("Unexpected reply from GET /agents");
  const name = str(r.name, 120) || "Agent";
  return {
    agentId,
    name,
    firstName: str(r.firstName, 60) || name.split(" ")[0]!,
    pointId: plainText(r.pointId, 80) ?? null,
    pointName: plainText(r.pointName, 120) ?? null,
    pointAddress: plainText(r.pointAddress, 200) ?? null,
    approved: r.approved === true,
    joinedAt: iso(r.joinedAt) ?? new Date().toISOString(),
  };
}

/** GET /agents/{id}/parcels: paid orders expected at or waiting at the point. Never the code. */
export async function erpParcels(agentId: string): Promise<ErpParcel[]> {
  const r = await erpCallOrRefusal<unknown[]>("GET", `/agents/${encodeURIComponent(agentId)}/parcels`);
  // 409: the point is switched off; nothing can be received there.
  if (!r.ok) return [];
  return (Array.isArray(r.data) ? r.data : []).flatMap((raw) => {
    const p = (raw ?? {}) as Record<string, unknown>;
    const orderId = str(p.orderId, 80);
    const orderNumber = str(p.orderNumber, 40);
    if (!orderId || !orderNumber) return [];
    return [{
      orderId,
      orderNumber,
      customerShortName: str(p.customerShortName, 60) || "Customer",
      items: str(p.items, 300),
      serialMasked: plainText(p.serialMasked, 40),
      stage: p.stage === "ready" ? "ready" : "expected",
      paid: p.paid === true,
      collectBy: iso(p.collectBy),
    }];
  });
}

export type ErpScan = { ok: true; orderId: string; orderNumber: string; customerShortName: string; alreadyIn: boolean } | { ok: false; error: string };

/** POST /parcels/scan: custody moves to the agent; the ERP texts the customer their code. */
export async function erpScanParcel(agentId: string, orderNumber: string): Promise<ErpScan> {
  const r = await erpCallOrRefusal<Record<string, unknown>>("POST", "/parcels/scan", { agentId, orderNumber });
  if (!r.ok) return { ok: false, error: r.error ?? `${orderNumber} can't be received right now. Call Deed support.` };
  return { ok: true, orderId: str(r.data.orderId, 80), orderNumber: str(r.data.orderNumber, 40) || orderNumber, customerShortName: str(r.data.customerShortName, 60) || "the customer", alreadyIn: r.data.alreadyIn === true };
}

export type ErpHandover = { ok: true; orderNumber: string } | { ok: false; wrong: true; triesLeft: number } | { ok: false; locked: true; until: Date } | { ok: false; error: string };

/** POST /orders/{id}/handover: the ERP checks the code, logs the try and books the hand-over fee. */
export async function erpHandOver(orderId: string, agentId: string, code: string): Promise<ErpHandover> {
  const r = await erpCallOrRefusal<Record<string, unknown>>("POST", `/orders/${encodeURIComponent(orderId)}/handover`, { agentId, code });
  if (!r.ok) return { ok: false, error: r.error ?? "This order can't be handed over right now. Call Deed support." };
  if (r.data.ok === true) return { ok: true, orderNumber: str(r.data.orderNumber, 40) };
  if (r.data.locked === true) return { ok: false, locked: true, until: new Date(iso(r.data.until) ?? Date.now() + 15 * 60_000) };
  if (r.data.wrong === true) return { ok: false, wrong: true, triesLeft: Math.max(0, Math.floor(num(r.data.triesLeft))) };
  throw new ErpCommerceError("Unexpected reply from POST /orders/{id}/handover");
}

/** POST /orders/{id}/collection-code: a new code by SMS from the ERP; the old one stops working. */
export async function erpNewCollectionCode(orderId: string, agentId?: string): Promise<boolean> {
  const r = await erpCallOrRefusal<Record<string, unknown>>("POST", `/orders/${encodeURIComponent(orderId)}/collection-code`, agentId ? { agentId } : {});
  return r.ok && r.data.sent === true;
}

/** GET /agents/{id}/earnings: the agent's lines in the ERP commission ledger and Finance's payouts. */
export async function erpEarnings(agentId: string): Promise<ErpEarnings> {
  const r = await erpCall<Record<string, unknown> | null>("GET", `/agents/${encodeURIComponent(agentId)}/earnings`);
  if (!r) return { lines: [], payouts: [], totals: { pending: 0, due: 0, held: 0, paid: 0 } };
  const lines = (Array.isArray(r.lines) ? r.lines : []).flatMap((raw): ErpEarningLine[] => {
    const l = (raw ?? {}) as Record<string, unknown>;
    const status = STATUSES.find((s) => s === l.status);
    const at = iso(l.at);
    if (!status || !at) return [];
    return [{ ref: str(l.ref, 80), kind: KINDS.find((k) => k === l.kind) ?? "other", orderNumber: plainText(l.orderNumber, 40), kes: num(l.kes), status, at, note: plainText(l.note, 200) }];
  });
  const payouts = (Array.isArray(r.payouts) ? r.payouts : []).flatMap((raw) => {
    const p = (raw ?? {}) as Record<string, unknown>;
    const at = iso(p.at);
    return at ? [{ ref: str(p.ref, 40), at, gross: num(p.gross), net: num(p.net) }] : [];
  });
  const t = (r.totals ?? {}) as Record<string, unknown>;
  return { lines, payouts, totals: { pending: num(t.pending), due: num(t.due), held: num(t.held), paid: num(t.paid) } };
}
