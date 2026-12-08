import "server-only";

import type { AgentPaymentLink } from "@prisma/client";

import { type Agent, COLLECTION_FEE, SALE_COMMISSION } from "./agents";
import { hashToken, maskPhone, newToken } from "./auth/tokens";
import { addToCart, loadCart } from "./cart";
import { availability, currentPrice, totalStock } from "./catalog";
import { db } from "./db";
import { erpEarnings } from "./erp/agents";
import { createLead, getProduct, getProducts, isMockMode } from "./erp/client";
import { normaliseKenyanPhone } from "./phone";
import { absoluteUrl } from "./site";
import { sendSms } from "./sms";

/**
 * The agent app's selling side (A5.3, A5.6, A5.7). The agent never handles
 * Deed's money (§9): a sale is a payment link the customer pays Deed through
 * by M-Pesa or card; commission is booked in the ERP commission ledger and
 * held until the return window closes (§9 agent controls, §20).
 */

export const LINK_HOURS = 48;
export const LINKS_PER_DAY = 30;
export const RETURN_WINDOW_DAYS = 7;
export const WITHHOLDING = 0.05;
export const GOLD_BADGE_COLLECTIONS = 50;

export const commissionOn = (kes: number) => Math.round(kes * SALE_COMMISSION);

const SELL_GROUPS: { label: string; departments: string[] }[] = [
  { label: "Laptops", departments: ["laptops"] },
  { label: "Phones and accessories", departments: ["parts-accessories", "phones-tablets"] },
  { label: "Printing", departments: ["printers-scanners"] },
  { label: "Screens and desktops", departments: ["desktops-monitors"] },
  { label: "Networking", departments: ["networking", "cctv-security"] },
];

/** What an agent can sell on the spot: in-stock Deed items (partner items are confirmed first, so not here). */
export async function sellCatalogue(now = Date.now()) {
  const products = (await getProducts()).filter((p) => (p.mode === "deed_renewed" || p.mode === "new_stocked") && availability(p).orderable && p.departmentSlug !== "software");
  const items = products.map((p) => {
    const price = currentPrice(p, now);
    return {
      id: p.id,
      name: p.unit ? `${p.name.split(" — ")[0]} · ${p.unit.passport.grade}` : p.name,
      specs: p.unit ? (p.name.split(" — ")[1] ?? "") : p.keySpecs.join(" · "),
      price,
      reference: p.campaign && price !== p.price ? p.price : undefined,
      commission: commissionOn(price),
      group: SELL_GROUPS.find((g) => g.departments.includes(p.departmentSlug))?.label ?? "Other",
      maxQty: p.unit ? 1 : Math.max(1, Math.min(10, totalStock(p))),
    };
  });
  const groups = SELL_GROUPS.map((g) => g.label).filter((l) => items.some((i) => i.group === l));
  return { items, groups };
}

export type LinkResult = { ok: true; id: string; total: number; commission: number } | { ok: false; error: string };

/** A5.3: build a cart and text the customer a link to pay Deed. Collection is at the agent's point. */
export async function sendPaymentLink(agent: Agent, agentPhone: string, customerPhoneInput: string, lines: { productId: string; quantity: number }[]): Promise<LinkResult> {
  const phone = normaliseKenyanPhone(customerPhoneInput);
  if (!phone) return { ok: false, error: "Enter the customer's Kenyan mobile number." };
  // The customer collects at the agent's point, so it must be one customers can choose.
  if (!agent.approved || !agent.pointId) return { ok: false, error: "Your point isn't switched on yet. Deed will tell you when you can sell." };
  // Self-dealing (§9): commission can't come from the agent's own purchases.
  if (phone === agentPhone) return { ok: false, error: "That's your own number. Buy at a Deed shop or online as a customer; agents don't earn on their own purchases." };
  const since = new Date(Date.now() - 86_400_000);
  if ((await db.agentPaymentLink.count({ where: { agentId: agent.agentId, createdAt: { gte: since } } })) >= LINKS_PER_DAY) return { ok: false, error: "You've sent the most links allowed today. Try again tomorrow." };

  const snapshot: { productId: string; name: string; quantity: number; unitPrice: number }[] = [];
  for (const l of lines.slice(0, 10)) {
    const p = await getProduct(l.productId);
    if (!p || !(p.mode === "deed_renewed" || p.mode === "new_stocked") || !availability(p).orderable) return { ok: false, error: "Something in the cart is no longer available. Remove it and try again." };
    const quantity = p.unit ? 1 : Math.max(1, Math.min(10, Math.floor(l.quantity)));
    snapshot.push({ productId: p.id, name: p.unit ? `${p.name.split(" — ")[0]} · Grade ${p.unit.passport.grade}` : p.name, quantity, unitPrice: currentPrice(p) });
  }
  if (!snapshot.length) return { ok: false, error: "Add something to the cart first." };
  const total = snapshot.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  const token = newToken();
  const link = await db.agentPaymentLink.create({
    data: { tokenHash: hashToken(token), agentId: agent.agentId, pointId: agent.pointId, customerPhone: phone, lines: snapshot, total, expiresAt: new Date(Date.now() + LINK_HOURS * 3_600_000) },
  });
  const first = snapshot[0]!.name.split(" · ")[0];
  await sendSms(phone, `Deed: ${agent.firstName} at ${agent.pointName} sent you ${first}${snapshot.length > 1 ? ` +${snapshot.length - 1}` : ""}, KES ${total.toLocaleString("en-KE")}. Pay Deed securely: ${absoluteUrl(`/xpress/pay/${token}`)} (valid ${LINK_HOURS} h)`);
  return { ok: true, id: link.id, total, commission: commissionOn(total) };
}

export async function findLink(token: string): Promise<AgentPaymentLink | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  return db.agentPaymentLink.findUnique({ where: { tokenHash: hashToken(token) } });
}

export type OpenResult = { ok: true; pointId: string } | { ok: false; error: string };

/** The customer opens the link: its items go into their cart, attributed to the agent, then normal checkout. */
export async function openLinkIntoCart(token: string): Promise<OpenResult> {
  const link = await findLink(token);
  if (!link) return { ok: false, error: "This link isn't valid." };
  if (link.orderNumber) return { ok: false, error: `This link was already used for order ${link.orderNumber}.` };
  if (link.expiresAt.getTime() < Date.now()) return { ok: false, error: "This link has expired. Ask the agent to send a new one." };
  for (const l of link.lines as unknown as { productId: string; quantity: number }[]) {
    const r = await addToCart({ productId: l.productId, quantity: l.quantity });
    if (!r.ok) return { ok: false, error: r.message };
  }
  const cart = await loadCart();
  if (cart.cartId) await db.cart.update({ where: { id: cart.cartId }, data: { agentLinkId: link.id } });
  await db.agentPaymentLink.update({ where: { id: link.id }, data: { openedAt: link.openedAt ?? new Date() } });
  return { ok: true, pointId: link.pointId };
}

// ---------------------------------------------------------------- earnings (A5.7)

export type EarningStatus = "pending" | "due" | "paid" | "held" | "cancelled";
export interface EarningLine {
  key: string;
  label: string;
  kes: number;
  status: EarningStatus;
  why?: string;
  at: Date;
}

/** Next Friday payout (Africa/Nairobi), the weekly run. */
export function nextPayoutDate(now = new Date()): Date {
  const d = new Date(now);
  const day = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + ((5 - day + 7) % 7 || 7));
  d.setUTCHours(9, 0, 0, 0);
  return d;
}

/**
 * Earnings. On a live site they are the ERP commission ledger
 * (GET /agents/{id}/earnings): what Finance sees under Agent commissions and pays.
 * On the sample catalogue they come from the store's own records:
 * Sales: 1.5% of the agent-linked lines, pending until handed over and the
 * return window has closed; a return cancels it. Collections: KES 100 per hand-over.
 */
export async function agentEarnings(agent: Agent, agentPhone: string, now = new Date()) {
  if (!isMockMode()) return erpAgentEarnings(agent, agentPhone, now);
  const paidOut = mockPayouts().get(agent.agentId) ?? { paidKeys: new Set<string>(), payouts: [] };
  const lines: EarningLine[] = [];
  const sales = await db.order.findMany({
    where: { agentCode: agent.agentId, paidAt: { not: null } },
    include: { items: true, events: { where: { state: { in: ["COLLECTED", "DELIVERED"] } }, take: 1 }, payments: { where: { status: "BOOKED" }, take: 1 } },
    orderBy: { paidAt: "desc" },
    take: 200,
  });
  for (const o of sales) {
    const base = o.items.reduce((n, i) => n + i.unitPrice * (i.quantity - i.refundedQuantity), 0);
    const handed = o.events[0]?.occurredAt;
    const key = `sale:${o.number}`;
    let status: EarningStatus;
    let why: string | undefined;
    if (base <= 0 || o.state === "REFUNDED" || o.state === "CANCELLED") [status, why] = ["cancelled", "Returned"];
    else if (o.contactPhone === agentPhone || o.payments[0]?.phone === agentPhone) [status, why] = ["held", "Held for review"];
    else if (paidOut.paidKeys.has(key)) status = "paid";
    else if (handed && now.getTime() - handed.getTime() > RETURN_WINDOW_DAYS * 86_400_000) status = "due";
    else [status, why] = ["pending", handed ? "until returns close" : "until collection"];
    lines.push({ key, label: `Sale ${o.number}`, kes: commissionOn(base), status, why, at: o.paidAt! });
  }
  const handovers = await db.orderEvent.findMany({
    where: { state: "COLLECTED", order: { collectionPointId: agent.pointId } },
    include: { order: { select: { number: true } } },
    orderBy: { occurredAt: "desc" },
    take: 200,
  });
  for (const h of handovers) {
    const key = `handover:${h.order.number}`;
    lines.push({ key, label: `Hand-over ${h.order.number}`, kes: COLLECTION_FEE, status: paidOut.paidKeys.has(key) ? "paid" : "due", at: h.occurredAt });
  }
  for (const p of paidOut.payouts) lines.push({ key: `payout:${p.id}`, label: `Payout ${p.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" })}`, kes: p.net, status: "paid", at: p.at });
  lines.sort((a, b) => b.at.getTime() - a.at.getTime());

  const sum = (s: EarningStatus) => lines.filter((l) => l.status === s && !l.key.startsWith("payout:")).reduce((n, l) => n + l.kes, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const month = lines.filter((l) => !l.key.startsWith("payout:") && l.status !== "cancelled" && l.at >= monthStart);
  const collections = month.filter((l) => l.key.startsWith("handover:")).length;
  const salesKes = month.filter((l) => l.key.startsWith("sale:")).reduce((n, l) => n + l.kes, 0);
  const due = sum("due");
  return {
    lines,
    pending: sum("pending"),
    held: sum("held"),
    due,
    dueNet: Math.round(due * (1 - WITHHOLDING)),
    nextPayout: nextPayoutDate(now),
    month: { total: collections * COLLECTION_FEE + salesKes, collections, salesKes },
    payoutTo: maskPhone(agentPhone),
    pendingWhy: "until collection and returns close",
  };
}

const short = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });

/** The ERP ledger in the agent app's words. Totals are the ERP's; nothing is recalculated here. */
async function erpAgentEarnings(agent: Agent, agentPhone: string, now: Date) {
  const e = await erpEarnings(agent.agentId);
  const lines: EarningLine[] = e.lines.map((l) => ({
    key: l.ref ? `${l.kind}:${l.ref}` : `${l.kind}:${l.orderNumber ?? l.at}`,
    label: l.kind === "sale" ? `Sale ${l.orderNumber ?? ""}`.trim() : l.kind === "handover" ? `Hand-over ${l.orderNumber ?? ""}`.trim() : l.kind === "referral" ? "Referral" : "Adjustment",
    kes: l.kes,
    status: l.status,
    why: l.note,
    at: new Date(l.at),
  }));
  for (const p of e.payouts) lines.push({ key: `payout:${p.ref || p.at}`, label: `Payout ${short(p.at)}`, kes: p.net, status: "paid", at: new Date(p.at) });
  lines.sort((a, b) => b.at.getTime() - a.at.getTime());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const month = e.lines.filter((l) => l.status !== "cancelled" && new Date(l.at) >= monthStart);
  const collections = month.filter((l) => l.kind === "handover").length;
  const salesKes = month.filter((l) => l.kind === "sale" && l.status !== "held").reduce((n, l) => n + l.kes, 0);
  const otherKes = month.filter((l) => l.kind !== "sale" && l.kind !== "handover").reduce((n, l) => n + l.kes, 0);
  return {
    lines,
    pending: e.totals.pending,
    held: e.totals.held,
    due: e.totals.due,
    dueNet: Math.round(e.totals.due * (1 - WITHHOLDING)),
    nextPayout: nextPayoutDate(now),
    month: { total: month.filter((l) => l.kind === "handover").reduce((n, l) => n + l.kes, 0) + salesKes + otherKes, collections, salesKes },
    payoutTo: maskPhone(agentPhone),
    pendingWhy: "until the customer has paid in full",
  };
}

// Payouts are the ERP's (weekly M-Pesa B2C from the commission ledger). On test sites a payout run is simulated.
interface PayoutState {
  paidKeys: Set<string>;
  payouts: { id: string; at: Date; gross: number; net: number }[];
}
function mockPayouts(): Map<string, PayoutState> {
  const g = globalThis as unknown as { __deedAgentPayouts?: Map<string, PayoutState> };
  return (g.__deedAgentPayouts ??= new Map());
}

export async function mockRunPayout(agent: Agent, agentPhone: string) {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Test sites only.");
  const e = await agentEarnings(agent, agentPhone);
  const due = e.lines.filter((l) => l.status === "due");
  if (!due.length) return;
  const state = mockPayouts().get(agent.agentId) ?? { paidKeys: new Set<string>(), payouts: [] };
  due.forEach((l) => state.paidKeys.add(l.key));
  const gross = due.reduce((n, l) => n + l.kes, 0);
  state.payouts.push({ id: String(state.payouts.length + 1), at: new Date(), gross, net: Math.round(gross * (1 - WITHHOLDING)) });
  mockPayouts().set(agent.agentId, state);
}

// ---------------------------------------------------------------- leads (A5.6)

export const LEAD_KINDS = {
  repair: { label: "Repair", icon: "screwdriver-wrench" },
  business: { label: "Business order", icon: "building" },
  trade_in: { label: "Trade-in", icon: "arrow-right-arrow-left" },
  other: { label: "Something else", icon: "comment" },
} as const;
export type LeadKind = keyof typeof LEAD_KINDS;
export const LEAD_STATUS = { new: ["New", "tone-muted"], with_sales: ["With sales", "tone-info"], booked: ["Booked", "tone-success"], won: ["Paid sale", "tone-success"], lost: ["Closed", "tone-muted"] } as const;

export async function addLead(agent: Agent, input: { kind: string; title: string; detail: string; customerName: string; customerPhone: string; consent: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(input.kind in LEAD_KINDS)) return { ok: false, error: "Choose what the customer needs." };
  const title = input.title.trim().slice(0, 80);
  if (title.length < 3) return { ok: false, error: "Say what they need, e.g. Office printers ×3." };
  const phone = normaliseKenyanPhone(input.customerPhone);
  if (!phone) return { ok: false, error: "Enter the customer's Kenyan mobile number." };
  if (input.customerName.trim().length < 2) return { ok: false, error: "Enter the customer's name." };
  // The customer agrees to be contacted before their number is shared (§20, Data Protection Act).
  if (!input.consent) return { ok: false, error: "Ask the customer if Deed may call them, and tick the box." };
  const kind = input.kind as LeadKind;
  const lead = await createLead({
    kind: "agent_referral",
    serviceType: kind,
    contactName: input.customerName.trim().slice(0, 80),
    phone,
    details: `${title}. ${input.detail.trim().slice(0, 500)}`,
    source: `xpress-agent:${agent.agentId}`,
    agentId: agent.agentId,
  });
  await db.agentLead.create({
    data: { agentId: agent.agentId, kind, title, detail: input.detail.trim().slice(0, 500), customerName: input.customerName.trim().slice(0, 80), customerPhone: phone, reference: lead.reference || null },
  });
  return { ok: true };
}
