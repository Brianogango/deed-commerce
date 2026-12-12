"use server";

import { localize } from "@/lib/i18n/messages";

import { redirect } from "next/navigation";

import { requirePhoneSession } from "@/lib/auth/session";
import { mockStaffReply } from "@/lib/erp/support";
import { answerTicket, notifyReply, raiseTicket, type SupportErrors } from "@/lib/support";

export interface NewTicketState {
  errors: SupportErrors;
  values?: { topic: string; subject: string; body: string; orderNumber: string };
}

async function raiseTicketInner(_prev: NewTicketState, form: FormData): Promise<NewTicketState> {
  const session = await requirePhoneSession("/account/support/new");
  const values = { topic: String(form.get("topic") ?? ""), subject: String(form.get("subject") ?? "").slice(0, 200), body: String(form.get("body") ?? "").slice(0, 3000), orderNumber: String(form.get("orderNumber") ?? "").slice(0, 20) };
  if (!session.fullAccess) return { errors: { form: "Confirm a past order first, so we know this account is yours." }, values };
  const r = await raiseTicket(session.customer, { ...values, orderNumber: values.orderNumber || undefined });
  if (!r.ok) return { errors: r.errors, values };
  redirect(`/account/support?t=${encodeURIComponent(r.ticketId)}&sent=1`);
}

export async function raiseTicketAction(...args: Parameters<typeof raiseTicketInner>) {
  return localize(await raiseTicketInner(...args));
}

async function replyInner(ticketId: string, body: string): Promise<{ error?: string }> {
  const session = await requirePhoneSession("/account/support");
  if (!session.fullAccess) return { error: "Confirm a past order first, so we know this account is yours." };
  const r = await answerTicket(session.customer.phone, String(ticketId).slice(0, 80), String(body));
  return r.ok ? {} : { error: r.error };
}

export async function replyAction(...args: Parameters<typeof replyInner>) {
  return localize(await replyInner(...args));
}

/** Test sites only: Deed Support answers or closes, then the ERP's ticket.replied event is applied. */
export async function mockStaffReplyAction(ticketId: string, close: boolean): Promise<void> {
  const session = await requirePhoneSession("/account/support");
  const { myTicket } = await import("@/lib/support");
  if (!(await myTicket(session.customer.phone, ticketId))) return;
  if (mockStaffReply(ticketId, close) && !close) await notifyReply(ticketId);
}
