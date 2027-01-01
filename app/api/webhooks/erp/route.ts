import { after } from "next/server";

import { Prisma } from "@prisma/client";

import { applyInvoiceIssued, applyInvoicePaid, applyOrderChange, applyQuotationChange } from "@/lib/business/erp-updates";
import { db } from "@/lib/db";
import { CACHE_TAGS } from "@/lib/erp/client";
import { expireTags } from "@/lib/refresh";
import type { ErpOrderEvent, ErpReturnEvent } from "@/lib/erp/commerce-types";
import { parseOrderUnits } from "@/lib/order-units";
import { applyOrderEvent, applyOrderUnits, applyPaymentStatus } from "@/lib/orders";
import { applyReturnEvent } from "@/lib/returns";
import { moderateReview } from "@/lib/reviews";
import { checkPriceAlerts, checkStockAlerts } from "@/lib/saved";
import { productHref } from "@/lib/catalog";
import { getProduct, getProducts } from "@/lib/erp/client";
import { submitUrls } from "@/lib/indexnow";
import { absoluteUrl } from "@/lib/site";
import { applyExchangeState } from "@/lib/exchanges";
import { isExchangeState } from "@/lib/erp/exchanges";
import { SIGNATURE_HEADER, verifySignature } from "@/lib/erp/signature";
import { isApplicationState } from "@/lib/erp/agent-applications";
import { isFinancingState } from "@/lib/erp/financing";
import { applyFinancingState } from "@/lib/financing";
import { isRepairState } from "@/lib/erp/repairs";
import { notifyReply } from "@/lib/support";
import { notifyApplicationStatus } from "@/lib/agent-apply";
import { applyStaffPhoneMove } from "@/lib/auth/security";
import { normaliseKenyanPhone } from "@/lib/phone";
import { revalidateStore } from "@/lib/revalidate";
import { applyCompanyStatus } from "@/lib/business/organisation";
import { applyDeedAuthenticatorReset } from "@/lib/business/mfa-reset";
import { isCompanyStatus } from "@/lib/erp/business";

/**
 * Signed ERP webhooks (§2, §11). The ERP tells the store about changes;
 * the store expires the matching cached pages so customers (and AI
 * assistants) see today's price within seconds.
 *
 * Body: { "id": "evt_…", "type": "catalog.changed", "data": { "product_ids": ["…"] } }
 *
 * catalog.changed, menu.changed and home.changed expire cached pages. Payment and order
 * events update the customer's view of their orders and are applied exactly
 * once, recorded in WebhookLog (§12).
 */

// Correctness over speed: after a price change, no one should be served the old price. expireTags
// (lib/refresh.ts) expires at once, in this copy of the shop and in every other one on the server.

export async function POST(request: Request) {
  const raw = await request.text();
  const check = verifySignature(request.headers.get(SIGNATURE_HEADER), raw, process.env.ERP_WEBHOOK_SECRET);
  if (!check.ok) {
    console.warn(`[webhook] rejected: ${check.reason}`);
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }

  let event: { id?: unknown; type?: unknown; data?: { product_ids?: unknown; [k: string]: unknown } };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (typeof event.type !== "string") return Response.json({ error: "missing event type" }, { status: 400 });

  const id = typeof event.id === "string" ? event.id : "unknown";
  switch (event.type) {
    case "catalog.changed": {
      const ids = Array.isArray(event.data?.product_ids) ? event.data.product_ids.filter((x): x is string => typeof x === "string") : [];
      // The product list carries every price and stock level, so the whole catalogue tag is expired;
      // the per-product tags make sure detail fetches for these ids are refreshed too.
      expireTags([CACHE_TAGS.catalog, ...ids.slice(0, 500).map((pid) => CACHE_TAGS.product(pid))], { catalogue: true });
      // Phase 4: price alerts for the changed products (one SMS per drop).
      const alerts = ids.length ? await checkPriceAlerts(ids.slice(0, 500)).catch((e) => (console.error("[alerts]", e), 0)) : 0;
      const backInStock = await checkStockAlerts().catch((e) => (console.error("[stock alerts]", e), 0));
      console.info(`[webhook] ${id} catalog.changed (${ids.length} products, ${alerts} price alerts, ${backInStock} back-in-stock alerts)`);
      // Phase 4: tell IndexNow search engines which product pages changed, after replying to the ERP.
      after(async () => {
        // Read now, so the next customer does not wait for it.
        await getProducts().catch(() => null);
        const urls: string[] = [];
        for (const pid of ids.slice(0, 500)) {
          const p = await getProduct(pid).catch(() => null);
          if (p) urls.push(absoluteUrl(productHref(p)));
        }
        if (urls.length) console.info(`[indexnow] ${await submitUrls(urls)} (${urls.length} URLs)`);
      });
      return Response.json({ ok: true, applied: "catalog.changed" });
    }
    case "menu.changed":
      // The ERP counts campaign banners (names, dates, placements, posters) as part of the menu and sends
      // menu.changed when one is saved, starts or ends; the home carousel and top bar read them.
      // The store's contact details (E-commerce → Settings → Contact details) are tagged with the menu too.
      expireTags([CACHE_TAGS.menu, CACHE_TAGS.campaigns, CACHE_TAGS.home]);
      console.info(`[webhook] ${id} menu.changed`);
      return Response.json({ ok: true, applied: "menu.changed" });
    case "home.changed":
      // Home slides edited in the ERP (Settings → Online store → Home slides).
      expireTags([CACHE_TAGS.home]);
      console.info(`[webhook] ${id} home.changed`);
      return Response.json({ ok: true, applied: "home.changed" });
    case "payment.booked":
    case "payment.failed":
    case "order.status_changed":
    case "order.units_assigned":
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        // Which serial left the shop, once staff delivered it in the ERP: the warranty certificate is asked for by it.
        if (event.type === "order.units_assigned") {
          const orderId = typeof d.order_id === "string" ? d.order_id : "";
          const units = parseOrderUnits(d.units);
          if (!orderId || !units.length) return false;
          return applyOrderUnits(orderId, units);
        }
        if (event.type === "order.status_changed") {
          const orderId = typeof d.order_id === "string" ? d.order_id : "";
          const state = typeof d.state === "string" ? d.state : "";
          if (!orderId || !state) return false;
          const units = parseOrderUnits(d.units);
          if (units.length) await applyOrderUnits(orderId, units);
          return applyOrderEvent(orderId, {
            eventId: id,
            state: state as ErpOrderEvent["state"],
            note: typeof d.note === "string" ? d.note : undefined,
            at: typeof d.at === "string" ? d.at : new Date().toISOString(),
            collectionCode: typeof d.collection_code === "string" ? d.collection_code : undefined,
            collectBy: typeof d.collect_by === "string" ? d.collect_by : undefined,
            invoiceNumber: typeof d.invoice_number === "string" ? d.invoice_number : undefined,
            priceValidUntil: typeof d.price_valid_until === "string" ? d.price_valid_until : undefined,
          });
        }
        const ref = typeof d.payment_ref === "string" ? d.payment_ref : "";
        if (!ref) return false;
        const status = event.type === "payment.booked" ? "booked" : d.status === "cancelled" ? "cancelled" : d.status === "expired" ? "expired" : "failed";
        await applyPaymentStatus(ref, status, typeof d.mpesa_receipt === "string" ? d.mpesa_receipt : undefined, typeof d.reason === "string" ? d.reason : undefined, typeof d.card_summary === "string" ? d.card_summary : undefined);
        return true;
      });
    case "refund.completed":
    case "return.status_changed":
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        const returnId = typeof d.return_id === "string" ? d.return_id : "";
        if (!returnId) return false;
        const creditNote = typeof d.credit_note === "string" ? d.credit_note : undefined;
        if (event.type === "refund.completed") return applyReturnEvent({ returnId, state: "refunded", refundStatus: "completed", creditNote });
        const state = typeof d.state === "string" ? d.state : "";
        if (!["requested", "approved", "received", "refunded", "replaced", "declined"].includes(state)) return false;
        const rs = typeof d.refund_status === "string" ? d.refund_status : undefined;
        return applyReturnEvent({
          returnId,
          state: state as ErpReturnEvent["state"],
          creditNote,
          refundStatus: rs && ["awaiting_approval", "approved", "sent", "completed"].includes(rs) ? (rs as ErpReturnEvent["refundStatus"]) : undefined,
        });
      });
    case "exchange.status_changed":
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        const exchangeId = typeof d.exchange_id === "string" ? d.exchange_id : "";
        if (!exchangeId || !isExchangeState(d.state)) return false;
        return applyExchangeState(exchangeId, d.state, typeof d.note === "string" ? d.note.slice(0, 300) : undefined);
      });
    case "lead.status_changed":
      // Agent referrals (A5.6): the CRM moves the lead along; the agent sees it on their Leads page.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        const reference = typeof d.reference === "string" ? d.reference : "";
        const status = typeof d.status === "string" && ["new", "with_sales", "booked", "won", "lost"].includes(d.status) ? d.status : "";
        if (!reference || !status) return false;
        const r = await db.agentLead.updateMany({ where: { reference }, data: { status } });
        return r.count > 0;
      });
    case "review.moderated":
      // Staff publish or reject verified-buyer reviews in the ERP's moderation queue (§12).
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        const reviewId = typeof d.review_id === "string" ? d.review_id : "";
        const decision = d.decision === "publish" ? "publish" : d.decision === "reject" ? "reject" : null;
        if (!reviewId || !decision) return false;
        const r = await moderateReview(reviewId, decision, typeof d.reason === "string" ? d.reason : undefined);
        if (!r) return false;
        expireTags([CACHE_TAGS.product(r.erpProductId)]);
        return true;
      });
    case "repair.status_changed":
      // Repairs are read live from the ERP and never stored here (A3.9); the account simply shows the new state.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.repair_id !== "string" || !isRepairState(d.state)) return false;
        revalidateStore("/account/repairs");
        return true;
      });
    case "ticket.replied":
      // Deed Support answered in the ERP helpdesk (A3.10): tell the customer, per their preferences.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        return typeof d.ticket_id === "string" ? notifyReply(d.ticket_id) : false;
      });
    case "agent_application.status_changed":
      // The Xpress manager moved an application on in the ERP (A6.4); the applicant hears by SMS.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.application_id !== "string" || !isApplicationState(d.state)) return false;
        return notifyApplicationStatus(d.application_id, d.state);
      });
    case "customer.phone_moved":
      // Lost phone: staff checked ID at a Deed shop and moved the customer (or agent) to a new number in the ERP.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        const oldPhone = normaliseKenyanPhone(String(d.old_phone ?? ""));
        const newPhone = normaliseKenyanPhone(String(d.new_phone ?? ""));
        if (!oldPhone || !newPhone) return false;
        return applyStaffPhoneMove({
          oldPhone,
          newPhone,
          staffName: typeof d.staff_name === "string" ? d.staff_name.slice(0, 80) : null,
          agentId: typeof d.agent_id === "string" ? d.agent_id.slice(0, 80) : null,
        });
      });
    case "financing.status_changed":
      // The pay-later partner decided, or paid Deed (A3.8): the order moves only on the partner's authorised settlement.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.application_id !== "string" || !isFinancingState(d.state)) return false;
        const ok = await applyFinancingState(d.application_id, d.state);
        revalidateStore("/account/financing");
        return ok;
      });
    case "company.status_changed":
      // Deed reviewed a business registration (A1.14): the organisation opens, or sees why not.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.company_id !== "string" || !isCompanyStatus(d.status)) return false;
        return applyCompanyStatus(d.company_id, d.status, typeof d.reason === "string" ? d.reason : null);
      });
    case "business.user_mfa_reset":
      // Deed let a portal user back in whose authenticator stopped working (ERP → Business accounts).
      // Always accepted: the ERP sends events in order, and one that can't apply must not hold up the rest.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.company_id !== "string" || typeof d.email !== "string") {
          console.warn(`[webhook] ${id} business.user_mfa_reset without company_id or email`);
          return true;
        }
        const outcome = await applyDeedAuthenticatorReset(d.company_id, d.email);
        console.info(`[webhook] ${id} business.user_mfa_reset: ${outcome}${typeof d.by === "string" ? ` (by ${d.by.slice(0, 80)})` : ""}`);
        return true;
      });
    case "business.order_changed":
      // A company's order moved on in the ERP (payment in, confirmed, delivered): the requester hears.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.company_id !== "string" || typeof d.order_number !== "string" || typeof d.status !== "string") return false;
        return applyOrderChange({ company_id: d.company_id, order_number: d.order_number, status: d.status, previous: typeof d.previous === "string" ? d.previous : undefined, previous_number: typeof d.previous_number === "string" ? d.previous_number : undefined });
      });
    case "business.quotation_changed":
      // Deed sent (or revised) a quotation: the administrators and whoever asked hear.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.company_id !== "string" || typeof d.number !== "string" || typeof d.status !== "string") return false;
        return applyQuotationChange({ company_id: d.company_id, number: d.number, status: d.status, total: typeof d.total === "number" ? d.total : null, for_text: typeof d.for_text === "string" ? d.for_text : undefined });
      });
    case "business.invoice_issued":
      // A new invoice for a company: finance hears; the ERP emails the PDF.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.company_id !== "string" || typeof d.invoice_number !== "string") return false;
        return applyInvoiceIssued({ company_id: d.company_id, invoice_number: d.invoice_number, total: typeof d.total === "number" ? d.total : undefined, balance: typeof d.balance === "number" ? d.balance : undefined });
      });
    case "business.invoice_paid":
      // An M-Pesa payment from Statements was booked against the invoice.
      return applyOnce(id, event.type, raw, async () => {
        const d = (event.data ?? {}) as Record<string, unknown>;
        if (typeof d.company_id !== "string" || typeof d.invoice_number !== "string" || typeof d.amount !== "number") return false;
        return applyInvoicePaid({ company_id: d.company_id, invoice_number: d.invoice_number, amount: d.amount, payment_ref: typeof d.payment_ref === "string" ? d.payment_ref : undefined, balance: typeof d.balance === "number" ? d.balance : undefined, mpesa_receipt: typeof d.mpesa_receipt === "string" ? d.mpesa_receipt : undefined });
      });
    case "business.invoice_payment_failed":
      // The person on Statements sees it there (the page asks the ERP); nothing to keep.
      return Response.json({ ok: true, applied: event.type });
    case "plan.updated":
      // Plans are read live from the ERP (A3.7: the balance is never kept on the commerce side), so there is nothing to store.
      console.info(`[webhook] ${id} plan.updated`);
      return Response.json({ ok: true, applied: "plan.updated" });
    default:
      console.warn(`[webhook] ${id} unknown event type ${event.type}`);
      return Response.json({ ok: true, applied: false }, { status: 202 });
  }
}

/** Applies an ERP event once: a repeat delivery of the same event id is acknowledged and skipped. */
async function applyOnce(id: string, type: string, raw: string, apply: () => Promise<boolean>) {
  if (id === "unknown") return Response.json({ error: "missing event id" }, { status: 400 });
  if (await db.webhookLog.findUnique({ where: { erpEventId: id } })) return Response.json({ ok: true, applied: "duplicate" });
  const applied = await apply();
  if (!applied) return Response.json({ ok: false, error: "unknown order or payment" }, { status: 404 });
  try {
    await db.webhookLog.create({ data: { erpEventId: id, type, payload: JSON.parse(raw) as Prisma.InputJsonValue } });
  } catch (err) {
    // A concurrent delivery of the same event already recorded it.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
  }
  console.info(`[webhook] ${id} ${type} applied`);
  return Response.json({ ok: true, applied: type });
}
