import "server-only";

import { randomBytes } from "node:crypto";

import { db } from "./db";
import { erpAgentById } from "./erp/accounts";
import { erpAgentByPhone, erpHandOver, erpNewCollectionCode, erpParcels, erpScanParcel } from "./erp/agents";
import { getLocations, isMockMode } from "./erp/client";
import { mockAdvanceOrder } from "./erp/commerce";
import { applyOrderEvent } from "./orders";
import { sendSms } from "./sms";

/**
 * Deed Xpress agents (A5, §9). The agent never handles Deed's money and never
 * sees the customer's collection code: the code is checked on the server (by
 * the ERP in production), and the agent only learns whether it matched.
 *
 * On a live site every step is the ERP's (lib/erp/agents.ts):
 *   GET  /agents?phone=           → the agent and their point
 *   GET  /agents/{id}/parcels     → parcels expected at or held by the point
 *   POST /parcels/scan            → custody moves to the agent; the ERP texts the customer the code
 *   POST /orders/{id}/handover    → { code } checked by the ERP, which logs every try and pays the fee
 *   POST /orders/{id}/collection-code → a new code by SMS from the ERP, cancelling the old one
 * The store then hears the new order state by the order.status_changed webhook.
 * It never texts a collection code itself on a live site.
 *
 * On the sample catalogue these run against the store's own orders.
 */

export const MAX_CODE_TRIES = 5;
export const LOCK_MS = 15 * 60_000;
/** §20: KES 100 per collection + 1.5% of each sale, paid after the return window closes. */
export const COLLECTION_FEE = 100;
export const SALE_COMMISSION = 0.015;

export interface Agent {
  agentId: string;
  name: string;
  firstName: string;
  pointId: string;
  pointName: string;
  pointAddress: string;
  approved: boolean;
  /** When the agent was activated; required courses are due from here (A5.8). */
  joinedAt: Date;
}

export interface Parcel {
  orderNumber: string;
  erpOrderId: string;
  /** First name and initial only (Jane W.). */
  customer: string;
  items: string;
  serial?: string;
  stage: "expected" | "ready";
  paid: boolean;
  collectBy?: Date;
}

const MOCK_AGENT_PHONE = process.env.MOCK_AGENT_PHONE ?? "+254700000901";

function shortName(name: string): string {
  const [first, last] = name.split(" ");
  return last ? `${first} ${last[0]}.` : (first ?? "Customer");
}

const MOCK_AGENT_ID = "agent-sample-a";

function fromErp(a: { agentId: string; name: string; firstName: string; pointId: string | null; pointName: string | null; pointAddress: string | null; approved: boolean; joinedAt: string }): Agent {
  // No point yet: the agent signs in but can't receive parcels or sell until staff set one up.
  return { agentId: a.agentId, name: a.name, firstName: a.firstName, pointId: a.pointId ?? "", pointName: a.pointName ?? "Your point", pointAddress: a.pointAddress ?? "", approved: a.approved && Boolean(a.pointId), joinedAt: new Date(a.joinedAt) };
}

/**
 * The Deed Xpress agent behind a store account. The first time an agent signs in
 * they're found by phone and the ERP agent id is saved on the account; from then
 * on they're found by that id. So:
 * - an agent who changes their number (Sign-in and security) keeps their point;
 * - a recycled SIM gets a new, empty store account and never the agent's point,
 *   and if the ERP has a different number for the agent than this account, the
 *   agent area stays shut until the two agree.
 */
export async function getAgentForCustomer(customer: { id: string; phone: string; erpAgentId: string | null }): Promise<Agent | null> {
  if (customer.erpAgentId) {
    if (isMockMode()) return customer.erpAgentId === MOCK_AGENT_ID ? mockAgent() : null;
    let a = await erpAgentById(customer.erpAgentId);
    if (!a) return null;
    if (a.phone && a.phone !== customer.phone) {
      // The number was changed here while the ERP was unreachable: send it again, then look once more.
      const { resendPhoneChanges } = await import("./auth/security");
      if (await resendPhoneChanges(customer.id).catch(() => false)) a = await erpAgentById(customer.erpAgentId);
      if (!a || (a.phone && a.phone !== customer.phone)) {
        console.warn(`[agents] agent ${customer.erpAgentId}: the ERP has a different number than store account ${customer.id}; agent area closed`);
        return null;
      }
    }
    return fromErp(a);
  }
  const agent = await getAgentByPhone(customer.phone);
  if (!agent) return null;
  // Already saved on another account: that account is the agent's (they changed number, or this SIM was recycled).
  const holder = await db.customer.findUnique({ where: { erpAgentId: agent.agentId }, select: { id: true } });
  if (holder && holder.id !== customer.id) {
    console.warn(`[agents] agent ${agent.agentId} belongs to store account ${holder.id}, not ${customer.id}; agent area closed`);
    return null;
  }
  if (!holder) await db.customer.update({ where: { id: customer.id }, data: { erpAgentId: agent.agentId } });
  return agent;
}

async function mockAgent(): Promise<Agent | null> {
  const point = (await getLocations()).find((l) => l.kind === "xpress");
  if (!point) return null;
  // Sample agent activated five days ago, so one required course is close to due.
  return { agentId: MOCK_AGENT_ID, name: "Joseph Mwangi", firstName: "Joseph", pointId: point.id, pointName: point.name, pointAddress: point.address, approved: true, joinedAt: new Date(Date.now() - 5 * 86_400_000) };
}

/** By phone only: the first sign-in of an agent, and the sign-up page. Use getAgentForCustomer for a signed-in account. */
export async function getAgentByPhone(phone: string): Promise<Agent | null> {
  if (!isMockMode()) {
    const a = await erpAgentByPhone(phone);
    return a ? fromErp(a) : null;
  }
  return phone === MOCK_AGENT_PHONE ? mockAgent() : null;
}

export async function listParcels(agent: Agent): Promise<Parcel[]> {
  if (!isMockMode()) {
    return (await erpParcels(agent.agentId)).map((p) => ({
      orderNumber: p.orderNumber,
      erpOrderId: p.orderId,
      customer: p.customerShortName,
      items: p.items,
      serial: p.serialMasked,
      stage: p.stage,
      paid: p.paid,
      collectBy: p.collectBy ? new Date(p.collectBy) : undefined,
    }));
  }
  const orders = await db.order.findMany({
    where: { collectionPointId: agent.pointId, fulfilment: "COLLECT", state: { in: ["PAID", "PREPARING", "READY_TO_COLLECT", "UNCOLLECTED", "PAID_NEEDS_RESOLUTION"] }, erpSaleOrderId: { not: null } },
    include: { items: true },
    orderBy: { createdAt: "asc" },
  });
  return orders.map((o) => ({
    orderNumber: o.number,
    erpOrderId: o.erpSaleOrderId!,
    customer: o.collectorName ? `${shortName(o.collectorName)} (for ${shortName(o.contactName)})` : shortName(o.contactName),
    items: o.items.map((i) => i.name.split(" · ")[0]).join(", "),
    serial: o.items.find((i) => i.serialMasked)?.serialMasked ?? undefined,
    stage: o.state === "READY_TO_COLLECT" || o.state === "UNCOLLECTED" ? "ready" : "expected",
    paid: o.paidAt !== null && o.state !== "PAID_NEEDS_RESOLUTION",
    collectBy: o.collectBy ?? undefined,
  }));
}

/** Normalises what a scanner or a person typed: "DEED-ORDER:DC-10482", "dc10482" → "DC-10482". */
export function parseParcelCode(raw: string): string | null {
  const m = raw.toUpperCase().match(/DC-?(\d{5,7})/);
  return m ? `DC-${m[1]}` : null;
}

export type ScanResult = { ok: true; orderNumber: string; customer: string } | { ok: false; message: string };

export async function scanParcel(agent: Agent, raw: string): Promise<ScanResult> {
  const number = parseParcelCode(raw);
  if (!number) return { ok: false, message: "That isn't a Deed parcel label. Try again, or type the order number." };
  if (!isMockMode()) {
    const r = await erpScanParcel(agent.agentId, number);
    return r.ok ? { ok: true, orderNumber: r.orderNumber, customer: r.customerShortName } : { ok: false, message: r.error };
  }
  const order = await db.order.findUnique({ where: { number } });
  if (!order || order.collectionPointId !== agent.pointId || order.fulfilment !== "COLLECT") return { ok: false, message: `${number} isn't addressed to your point. Don't accept it; the rider takes it back.` };
  if (order.state === "READY_TO_COLLECT") return { ok: true, orderNumber: number, customer: shortName(order.contactName) };
  if (!["PAID", "PREPARING"].includes(order.state)) return { ok: false, message: `${number} can't be received right now. Call Deed support.` };
  // Mock ERP: custody moves to the agent, the ERP issues the code and texts the customer.
  for (let i = 0; i < 3; i++) {
    const fresh = await db.order.findUnique({ where: { number } });
    if (fresh?.state === "READY_TO_COLLECT") break;
    const e = mockAdvanceOrder(order.erpSaleOrderId!);
    if (!e) break;
    if (e.state === "ready_to_collect") e.note = `At ${agent.pointName.split(",")[0]}. We've sent your code by SMS.`;
    await applyOrderEvent(order.erpSaleOrderId!, e);
  }
  const ready = await db.order.findUnique({ where: { number } });
  if (ready?.collectionCode) {
    await sendSms(ready.contactPhone, `Your Deed order ${number} is ready at ${agent.pointName}. Your collection code is ${ready.collectionCode}.${ready.collectorName ? ` ${ready.collectorName} can collect it with their ID and this code.` : ""} Give it only when the item is in your hands.`);
    // Someone collecting for the customer gets the code too (as the ERP does on the live site).
    if (ready.collectorPhone && ready.collectorPhone !== ready.contactPhone) {
      await sendSms(ready.collectorPhone, `Deed order ${number} for ${shortName(ready.contactName)} is ready at ${agent.pointName}. Bring your ID. Collection code: ${ready.collectionCode}.`);
    }
  }
  return { ok: true, orderNumber: number, customer: shortName(order.contactName) };
}

export type HandoverResult =
  | { ok: true; orderNumber: string }
  | { ok: false; reason: "wrong"; triesLeft: number }
  | { ok: false; reason: "locked"; until: Date }
  | { ok: false; reason: "not_ready" | "not_paid" | "not_here"; message: string };

async function recentFailures(orderId: string) {
  const lastSuccessOrReset = await db.handoverAttempt.findFirst({ where: { orderId, success: true }, orderBy: { createdAt: "desc" } });
  return db.handoverAttempt.findMany({
    where: { orderId, success: false, createdAt: { gte: new Date(Math.max(Date.now() - LOCK_MS, lastSuccessOrReset?.createdAt.getTime() ?? 0)) } },
    orderBy: { createdAt: "asc" },
  });
}

export async function lockState(orderId: string): Promise<{ locked: boolean; until?: Date; triesLeft: number }> {
  const fails = await recentFailures(orderId);
  if (fails.length >= MAX_CODE_TRIES) return { locked: true, until: new Date(fails[MAX_CODE_TRIES - 1]!.createdAt.getTime() + LOCK_MS), triesLeft: 0 };
  return { locked: false, triesLeft: MAX_CODE_TRIES - fails.length };
}

/** §9: 5 tries, then a 15-minute lock; every attempt is logged. Paid orders only. */
export async function handOver(agent: Agent, agentPhone: string, number: string, code: string): Promise<HandoverResult> {
  if (!isMockMode()) {
    // The ERP knows the order by its id; the agent's own parcel list maps the number to it.
    const parcel = (await listParcels(agent)).find((p) => p.orderNumber === number);
    if (!parcel) return { ok: false, reason: "not_here", message: "This order isn't at your point." };
    if (parcel.stage !== "ready") return { ok: false, reason: "not_ready", message: "Scan the parcel in before handing it over." };
    const r = await erpHandOver(parcel.erpOrderId, agent.agentId, code);
    if (r.ok) return { ok: true, orderNumber: r.orderNumber || number };
    if ("locked" in r) return { ok: false, reason: "locked", until: r.until };
    if ("wrong" in r) return { ok: false, reason: "wrong", triesLeft: r.triesLeft };
    return { ok: false, reason: "not_here", message: r.error };
  }
  const order = await db.order.findUnique({ where: { number } });
  if (!order || order.collectionPointId !== agent.pointId) return { ok: false, reason: "not_here", message: "This order isn't at your point." };
  if (!order.paidAt || order.state === "PAID_NEEDS_RESOLUTION") return { ok: false, reason: "not_paid", message: "This order isn't paid. It cannot be released." };
  if (order.state !== "READY_TO_COLLECT" && order.state !== "UNCOLLECTED") return { ok: false, reason: "not_ready", message: "Scan the parcel in before handing it over." };
  const lock = await lockState(order.id);
  if (lock.locked) return { ok: false, reason: "locked", until: lock.until! };

  const match = /^\d{4}$/.test(code) && order.collectionCode !== null && code === order.collectionCode;
  await db.handoverAttempt.create({ data: { orderId: order.id, agentPhone, success: match } });
  if (!match) {
    const after = await lockState(order.id);
    return after.locked ? { ok: false, reason: "locked", until: after.until! } : { ok: false, reason: "wrong", triesLeft: after.triesLeft };
  }
  const e = { eventId: `evt_handover_${randomBytes(6).toString("hex")}`, state: "collected" as const, note: `Collected at ${agent.pointName.split(",")[0]}`, at: new Date().toISOString() };
  if (isMockMode()) mockAdvanceOrder(order.erpSaleOrderId!);
  await applyOrderEvent(order.erpSaleOrderId!, e);
  await db.order.update({ where: { id: order.id }, data: { collectionCode: null } });
  return { ok: true, orderNumber: number };
}

/** "Send a new code" (§9): the old code stops working; the lock timer is not reset. */
export async function reissueCollectionCode(orderId: string): Promise<boolean> {
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order || order.state !== "READY_TO_COLLECT") return false;
  // Live site: the ERP issues and texts the code, then sends the new one by webhook.
  if (!isMockMode()) return order.erpSaleOrderId ? erpNewCollectionCode(order.erpSaleOrderId) : false;
  const code = String(1000 + (randomBytes(2).readUInt16BE(0) % 9000));
  await db.order.update({ where: { id: order.id }, data: { collectionCode: code } });
  await sendSms(order.contactPhone, `Your new Deed collection code for ${order.number} is ${code}. The old code no longer works.`);
  return true;
}
