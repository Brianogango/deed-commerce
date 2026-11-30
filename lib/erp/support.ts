import "server-only";

import { randomBytes } from "node:crypto";

import { erpCall, plainText } from "./call";
import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";

/**
 * Support tickets (A3.10) live in the ERP's helpdesk, which routes each one to
 * the team authorised for its topic. The store raises tickets, shows the
 * conversation, and sends the customer's replies; it keeps only which ticket
 * belongs to which customer, so it can tell them when Deed answers.
 *
 * ERP endpoints (to agree):
 *   POST /tickets                    { customerPhone, customerName, topic, subject, body, orderNumber?, photoUrls? } → { ticketId, number }
 *   GET  /tickets?customerPhone=     summaries
 *   GET  /tickets/{id}               summary + messages
 *   POST /tickets/{id}/messages      { body }
 * Event: ticket.replied { ticket_id }
 */

export const TOPICS = ["delivery", "order", "billing", "product", "warranty", "account", "other"] as const;
export type Topic = (typeof TOPICS)[number];
export const isTopic = (t: unknown): t is Topic => typeof t === "string" && (TOPICS as readonly string[]).includes(t);

export type TicketState = "open" | "answered" | "closed";
const STATES: TicketState[] = ["open", "answered", "closed"];

export interface TicketSummary {
  ticketId: string;
  number: string;
  topic: Topic;
  subject: string;
  orderNumber?: string;
  state: TicketState;
  openedAt: string;
  updatedAt: string;
}
export interface TicketMessage {
  from: "customer" | "staff";
  /** Staff first name and team, e.g. "Deed Support · Brian". Never staff contact details. */
  author?: string;
  body: string;
  at: string;
}
export interface Ticket extends TicketSummary {
  messages: TicketMessage[];
}

function parseSummary(x: Record<string, unknown>): TicketSummary | null {
  const ticketId = plainText(x.ticketId, 80);
  const number = plainText(x.number, 40);
  if (!ticketId || !number || !STATES.includes(x.state as TicketState)) return null;
  return {
    ticketId,
    number,
    topic: isTopic(x.topic) ? x.topic : "other",
    subject: plainText(x.subject, 120) ?? number,
    orderNumber: plainText(x.orderNumber, 20),
    state: x.state as TicketState,
    openedAt: plainText(x.openedAt, 40) ?? new Date().toISOString(),
    updatedAt: plainText(x.updatedAt, 40) ?? new Date().toISOString(),
  };
}

export async function listTickets(customerPhone: string): Promise<TicketSummary[]> {
  if (!isMockMode()) {
    const r = await erpCall<unknown[] | null>("GET", `/tickets?customerPhone=${encodeURIComponent(customerPhone)}`);
    return (Array.isArray(r) ? r : []).map((x) => parseSummary(x as Record<string, unknown>)).filter((x): x is TicketSummary => Boolean(x));
  }
  return [...mock.tickets.values()]
    .filter((t) => t.phone === customerPhone)
    .map(({ phone: _p, messages: _m, ...t }) => t)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getTicket(ticketId: string): Promise<Ticket | null> {
  if (!isMockMode()) {
    const r = await erpCall<Record<string, unknown> | null>("GET", `/tickets/${encodeURIComponent(ticketId)}`);
    const s = r && parseSummary(r);
    if (!s) return null;
    const messages = (Array.isArray(r.messages) ? r.messages : [])
      .map((m) => m as Record<string, unknown>)
      .filter((m) => (m.from === "customer" || m.from === "staff") && plainText(m.body, 4000))
      .map((m) => ({ from: m.from as "customer" | "staff", author: plainText(m.author, 60), body: plainText(m.body, 4000)!, at: plainText(m.at, 40) ?? s.updatedAt }));
    return { ...s, messages };
  }
  const t = [...mock.tickets.values()].find((x) => x.ticketId === ticketId);
  if (!t) return null;
  const { phone: _p, ...rest } = t;
  return { ...rest, messages: [...t.messages] };
}

export async function createTicket(input: { customerPhone: string; customerName: string; topic: Topic; subject: string; body: string; orderNumber?: string }): Promise<{ ticketId: string; number: string }> {
  if (!isMockMode()) {
    const r = await erpCall<{ ticketId?: unknown; number?: unknown } | null>("POST", "/tickets", input);
    const ticketId = plainText(r?.ticketId, 80);
    const number = plainText(r?.number, 40);
    if (!ticketId || !number) throw new ErpCommerceError("Unexpected reply from POST /tickets");
    return { ticketId, number };
  }
  mock.n += 1;
  const now = new Date().toISOString();
  const t: MockTicket = { ticketId: `tkt_${randomBytes(6).toString("hex")}`, number: `T-${String(Date.now()).slice(-5)}${mock.n}`, topic: input.topic, subject: input.subject, orderNumber: input.orderNumber, state: "open", openedAt: now, updatedAt: now, phone: input.customerPhone, messages: [{ from: "customer", body: input.body, at: now }] };
  mock.tickets.set(t.ticketId, t);
  return { ticketId: t.ticketId, number: t.number };
}

export async function replyToTicket(ticketId: string, body: string): Promise<void> {
  if (!isMockMode()) {
    await erpCall("POST", `/tickets/${encodeURIComponent(ticketId)}/messages`, { body });
    return;
  }
  const t = mock.tickets.get(ticketId);
  if (!t) throw new ErpCommerceError("No such ticket");
  const now = new Date().toISOString();
  t.messages.push({ from: "customer", body, at: now });
  Object.assign(t, { state: "open", updatedAt: now });
}

// ---------------------------------------------------------------- mock (test sites)

interface MockTicket extends Ticket {
  phone: string;
}
interface MockTickets {
  n: number;
  tickets: Map<string, MockTicket>;
}
const g = globalThis as unknown as { __deedMockTickets?: MockTickets };
const mock: MockTickets = (g.__deedMockTickets ??= { n: 30, tickets: new Map() });

/** Test sites only: Deed Support answers (or closes) the ticket, as staff would in the ERP helpdesk. */
export function mockStaffReply(ticketId: string, close = false): boolean {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
  const t = mock.tickets.get(ticketId);
  if (!t) return false;
  const now = new Date().toISOString();
  if (close) Object.assign(t, { state: "closed", updatedAt: now });
  else {
    t.messages.push({ from: "staff", author: "Deed Support · Brian", body: "Thanks for telling us. We're checking with the team and will reply here by tomorrow, 5 pm.", at: now });
    Object.assign(t, { state: "answered", updatedAt: now });
  }
  return true;
}
