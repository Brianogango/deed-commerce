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
export async function applyOrderChange(d: { company_id: string; order_number: string; status: string; previous?: string }): Promise<boolean> {
  const org = await db.organisation.findUnique({ where: { erpCompanyId: d.company_id }, select: { id: true } });
  if (!org) return false;
  const pr = await db.purchaseRequest.findFirst({ where: { organisationId: org.id, orderNumber: d.order_number }, select: { id: true, requesterId: true, state: true } });
  if (pr && (d.status === "delivered" || d.status === "partly_delivered") && pr.state !== "delivered") {
    await db.purchaseRequest.update({ where: { id: pr.id }, data: { state: d.status === "delivered" ? "delivered" : "ordered" } });
  }
  const text = ORDER_TEXT[d.status]?.(d.order_number, d.previous) ?? null;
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
