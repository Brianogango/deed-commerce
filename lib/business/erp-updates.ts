import "server-only";

import { revalidatePath } from "next/cache";

import { db } from "../db";
import { sendSms } from "../sms";

/**
 * The ERP tells the store when a company's order or quotation moves on
 * (business.order_changed, business.quotation_changed). The portal reads its
 * lists live from the ERP, so this only keeps the purchase request in step and
 * texts the people concerned.
 */

const KES = new Intl.NumberFormat("en-KE");
const ORDER_TEXT: Record<string, (n: string, from?: string) => string | null> = {
  preparing: (n, from) => (from === "awaiting_payment" ? `Deed Business: payment for order ${n} is in. We're preparing it now.` : from === "awaiting_credit_approval" ? `Deed Business: order ${n} is approved on credit. We're preparing it now.` : `Deed Business: order ${n} is confirmed and being prepared.`),
  partly_delivered: (n) => `Deed Business: part of order ${n} has been delivered. See what's left at business.deed.africa/orders`,
  delivered: (n) => `Deed Business: order ${n} has been delivered. The delivery note and serials are at business.deed.africa/orders`,
  // Sales confirmed the quote: the ERP issued the proforma, and only now can it be paid.
  awaiting_payment: (n, from) => (from === "awaiting_quote" || from === "expired" ? `Deed Business: Deed confirmed order ${n} and issued its proforma. Pay it at business.deed.africa/orders` : null),
  expired: (n) => `Deed Business: the proforma for order ${n} expired unpaid. Deed will send a new one if you still need it.`,
  cancelled: (n) => `Deed Business: Deed cancelled order ${n}. Nothing is owed for it.`,
};

async function textUsers(ids: string[], text: string) {
  const users = await db.businessUser.findMany({ where: { id: { in: ids }, active: true, phone: { not: null } }, select: { phone: true } });
  for (const u of new Set(users.map((x) => x.phone!))) {
    // A failed SMS shouldn't fail the webhook; the portal shows the change either way.
    await sendSms(u, text).catch((e) => console.warn(`[business] update SMS failed: ${(e as Error).message}`));
  }
}

async function admins(organisationId: string) {
  return (await db.businessUser.findMany({ where: { organisationId, active: true, roles: { has: "admin" } }, select: { id: true } })).map((u) => u.id);
}

/** business.order_changed: the requester hears (or the administrators, for an order Deed placed for them). */
export async function applyOrderChange(d: { company_id: string; order_number: string; status: string; previous?: string; previous_number?: string }): Promise<boolean> {
  const org = await db.organisation.findUnique({ where: { erpCompanyId: d.company_id }, select: { id: true } });
  if (!org) return false;
  // Confirmed in Sales, the order gets an SO/ number; the request still has the quotation number it was placed under.
  const numbers = [d.order_number, ...(d.previous_number ? [d.previous_number] : [])];
  const pr = await db.purchaseRequest.findFirst({ where: { organisationId: org.id, orderNumber: { in: numbers } }, select: { id: true, requesterId: true, state: true, orderNumber: true } });
  if (pr && pr.orderNumber !== d.order_number) await db.purchaseRequest.update({ where: { id: pr.id }, data: { orderNumber: d.order_number } });
  if (pr && (d.status === "delivered" || d.status === "partly_delivered") && pr.state !== "delivered") {
    await db.purchaseRequest.update({ where: { id: pr.id }, data: { state: d.status === "delivered" ? "delivered" : "ordered" } });
  }
  if (pr && d.status === "cancelled" && pr.state !== "cancelled") await db.purchaseRequest.update({ where: { id: pr.id }, data: { state: "cancelled" } });
  // A cancelled or expired order Deed placed for them isn't news for the administrators.
  const text = !pr && (d.status === "cancelled" || d.status === "expired") ? null : (ORDER_TEXT[d.status]?.(d.order_number, d.previous) ?? null);
  if (text) await textUsers(pr ? [pr.requesterId] : await admins(org.id), text);
  revalidatePath("/b/orders");
  revalidatePath("/b");
  return true;
}

/** business.quotation_changed: a quotation is ready (or revised) — the administrators and whoever asked for one hear. */
export async function applyQuotationChange(d: { company_id: string; number: string; status: string; total?: number | null; for_text?: string }): Promise<boolean> {
  const org = await db.organisation.findUnique({ where: { erpCompanyId: d.company_id }, select: { id: true } });
  if (!org) return false;
  if (d.status === "ready" || d.status === "revised") {
    const what = d.for_text ? ` for ${d.for_text.slice(0, 60)}` : "";
    const price = d.total ? `, KES ${KES.format(d.total)}` : "";
    const asked = (await db.businessRfq.findMany({ where: { organisationId: org.id, number: d.number }, select: { requesterId: true } })).map((r) => r.requesterId);
    await textUsers([...(await admins(org.id)), ...asked], `Deed Business: ${d.status === "revised" ? "a revised" : "your"} quotation ${d.number}${what} is ready${price}. Accept it at business.deed.africa/quotations`);
  }
  revalidatePath("/b/quotations");
  return true;
}

/** Finance users (or, if none, the administrators): who hears about invoices. */
async function financeOrAdmins(organisationId: string) {
  const finance = (await db.businessUser.findMany({ where: { organisationId, active: true, roles: { has: "finance" } }, select: { id: true } })).map((u) => u.id);
  return finance.length ? finance : admins(organisationId);
}

/** business.invoice_issued: a new invoice; finance hears (the PDF goes by email from the ERP). */
export async function applyInvoiceIssued(d: { company_id: string; invoice_number: string; total?: number; balance?: number }): Promise<boolean> {
  const org = await db.organisation.findUnique({ where: { erpCompanyId: d.company_id }, select: { id: true } });
  if (!org) return false;
  const owed = d.balance ?? d.total;
  if (owed && owed > 0) await textUsers(await financeOrAdmins(org.id), `Deed Business: invoice ${d.invoice_number} for KES ${KES.format(d.total ?? owed)} is ready. Pay it by M-Pesa at business.deed.africa/statements`);
  revalidatePath("/b/statements");
  return true;
}

/** business.invoice_paid: an M-Pesa payment from Statements was booked; whoever sent the prompt hears. */
export async function applyInvoicePaid(d: { company_id: string; invoice_number: string; payment_ref?: string; amount: number; balance?: number; mpesa_receipt?: string }): Promise<boolean> {
  const org = await db.organisation.findUnique({ where: { erpCompanyId: d.company_id }, select: { id: true } });
  if (!org) return false;
  const prompt = d.payment_ref ? await db.businessInvoicePayment.findFirst({ where: { ref: d.payment_ref, organisationId: org.id }, select: { userId: true } }) : null;
  const left = d.balance && d.balance > 0 ? ` KES ${KES.format(d.balance)} is still open.` : " It is now paid in full.";
  await textUsers(prompt ? [prompt.userId] : await financeOrAdmins(org.id), `Deed Business: we received KES ${KES.format(d.amount)}${d.mpesa_receipt ? ` (M-Pesa ${d.mpesa_receipt})` : ""} for invoice ${d.invoice_number}.${left}`);
  revalidatePath("/b/statements");
  revalidatePath("/b");
  return true;
}
