import "server-only";

import { db } from "./db";
import { ErpCommerceError } from "./erp/commerce";
import { createTicket, getTicket, isTopic, listTickets, replyToTicket, type Ticket, type TicketSummary, type Topic } from "./erp/support";
import { wants } from "./messages";
import { absoluteUrl } from "./site";
import { sendSms } from "./sms";
import { fullName } from "./format";

/**
 * Support tickets (A3.10). The helpdesk is the ERP's; this file checks that a
 * ticket is the customer's own, raises and answers tickets, and tells the
 * customer when Deed replies (by SMS today, per their preferences).
 */

export type SupportErrors = Partial<Record<"topic" | "subject" | "body" | "form", string>>;

const LIMITS = { subject: 120, body: 2000 };
/** §9: at most this many new tickets a day per customer. */
const PER_DAY = 5;

export async function myTickets(phone: string): Promise<TicketSummary[]> {
  return listTickets(phone);
}

/** The ticket, only if it belongs to this customer's number. */
export async function myTicket(phone: string, ticketId: string): Promise<Ticket | null> {
  const mine = (await listTickets(phone)).some((t) => t.ticketId === ticketId);
  return mine ? getTicket(ticketId) : null;
}

export async function raiseTicket(customer: { id: string; phone: string; firstName: string | null; lastName: string | null }, input: { topic: unknown; subject: string; body: string; orderNumber?: string }): Promise<{ ok: true; ticketId: string } | { ok: false; errors: SupportErrors }> {
  const errors: SupportErrors = {};
  if (!isTopic(input.topic)) errors.topic = "Choose what it's about.";
  const subject = input.subject.trim().slice(0, LIMITS.subject);
  const body = input.body.trim().slice(0, LIMITS.body);
  if (subject.length < 3) errors.subject = "Add a short subject.";
  if (body.length < 10) errors.body = "Tell us a little more (at least 10 characters).";
  if (Object.keys(errors).length) return { ok: false, errors };
  const today = await db.supportTicket.count({ where: { customerId: customer.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= PER_DAY) return { ok: false, errors: { form: "You've sent several requests today. We'll answer those first; for anything urgent, call us." } };
  // Only the customer's own order numbers are passed on.
  const order = input.orderNumber ? await db.order.findFirst({ where: { number: input.orderNumber, customerId: customer.id }, select: { number: true } }) : null;
  try {
    const t = await createTicket({ customerPhone: customer.phone, customerName: fullName(customer) || "Customer", topic: input.topic as Topic, subject, body, orderNumber: order?.number });
    await db.supportTicket.create({ data: { customerId: customer.id, erpTicketId: t.ticketId, number: t.number } });
    return { ok: true, ticketId: t.ticketId };
  } catch (err) {
    if (!(err instanceof ErpCommerceError)) throw err;
    console.error("[support] could not raise a ticket", err);
    return { ok: false, errors: { form: "We can't reach our support system right now. Nothing was sent; try again in a few minutes, or call us." } };
  }
}

export async function answerTicket(phone: string, ticketId: string, body: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const text = body.trim().slice(0, LIMITS.body);
  if (text.length < 2) return { ok: false, error: "Write your reply first." };
  const t = await myTicket(phone, ticketId);
  if (!t) return { ok: false, error: "We can't find that request on your account." };
  if (t.state === "closed") return { ok: false, error: "This request is closed. Start a new one if you still need help." };
  try {
    await replyToTicket(ticketId, text);
    return { ok: true };
  } catch (err) {
    if (!(err instanceof ErpCommerceError)) throw err;
    return { ok: false, error: "We can't reach our support system right now. Nothing was sent; try again in a few minutes, or call us." };
  }
}

/** ticket.replied: tell the customer, unless they've switched support replies off. */
export async function notifyReply(erpTicketId: string): Promise<boolean> {
  const ref = await db.supportTicket.findUnique({ where: { erpTicketId }, include: { customer: true } });
  if (!ref) return false;
  if (ref.customer.phone && (await wants(ref.customerId, "support", "sms"))) {
    await sendSms(ref.customer.phone, `Deed Support replied to your request ${ref.number}. Read it at ${absoluteUrl(`/account/support?t=${encodeURIComponent(erpTicketId)}`)}`);
  }
  return true;
}
