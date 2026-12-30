import "server-only";

import type { Prisma, PurchaseRequest } from "@prisma/client";

import { db } from "../db";
import { businessCatalogue } from "./catalogue";
import { linesVat, VAT_RATE } from "./vat";
import { createBusinessOrder, creditFor, getCompany, getQuotation, NotServedError, type OrderStatus, paysUpfront } from "../erp/business";
import { can } from "./roles";
import { buildRoute, currentStep, gapMessage, type RouteStep } from "./routing";
import { type BizSession, secondFactorDone } from "./session";

/**
 * Purchase requests (A4.2) and approvals (A4.3). Prices are the store's own
 * (lib/business/catalogue.ts); a discount comes on a quotation. Credit is checked when the request is created and shown to
 * the approver, and the ERP re-confirms it when it receives the order.
 * Until Deed grants a credit line the organisation pays upfront: the final
 * approval places the order and the ERP issues a proforma to pay.
 */

export interface RequestLine {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface NewRequestInput {
  lines: { productId: string; quantity: number }[];
  costCentre: string;
  neededBy?: string;
  deliverTo: string;
  reason: string;
  /** Accept this quotation Deed sent: its lines and prices, not the catalogue's. */
  quotationNumber?: string;
}

export async function routePreview(s: BizSession, total: number, costCentre: string, offCatalogue = false) {
  const org = s.user.organisation;
  // Deed doesn't see or check a customer's internal budgets: the approval rules decide who signs off.
  const [rules, people, company] = await Promise.all([
    db.approvalRule.findMany({ where: { organisationId: org.id } }),
    db.businessUser.findMany({ where: { organisationId: org.id } }),
    getCompany(org.erpCompanyId!),
  ]);
  const upfront = paysUpfront(company);
  // By limit the order has to fit in what is left; by period nothing may be overdue; by both, both.
  const credit = creditFor(company, total);
  const route = buildRoute(rules, people, { total, offCatalogue, requesterId: s.user.id });
  // Upfront orders don't draw on credit, so there is nothing to be over.
  return { route, upfront, creditWithin: upfront || credit.within, available: credit.available, shortfall: upfront ? 0 : credit.shortfall, creditHold: upfront ? null : credit.hold };
}

/** `ordered`: the requester is the company's only approver, so their request was approved and placed at once. */
export async function createRequest(s: BizSession, input: NewRequestInput): Promise<{ ok: true; number: string; ordered?: string; orderStatus?: OrderStatus } | { ok: false; error: string }> {
  const org = s.user.organisation;
  if (!can(s.user.roles, "request")) return { ok: false, error: "Your role can't raise requests." };
  if (org.status !== "active" || !org.erpCompanyId) return { ok: false, error: "Deed is still reviewing your organisation. You can raise requests once it's approved." };
  const lines: RequestLine[] = [];
  let quoted: number | null = null;
  if (input.quotationNumber) {
    // A quotation is taken as Deed priced it; the ERP checks it again when the order is placed.
    const q = await getQuotation(org.erpCompanyId, input.quotationNumber);
    if (!q || (q.status !== "ready" && q.status !== "revised")) return { ok: false, error: "That quotation can't be accepted any more. Ask Deed sales for a new one." };
    if (await db.purchaseRequest.findFirst({ where: { organisationId: org.id, quotationNumber: q.number, state: { in: ["pending", "ordered", "delivered"] } } })) return { ok: false, error: `Quotation ${q.number} already has a purchase request.` };
    lines.push(...q.lines);
    quoted = q.total ?? q.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  } else {
    const catalogue = await businessCatalogue();
    for (const l of input.lines) {
      const item = catalogue.find((c) => c.productId === l.productId);
      const quantity = Math.floor(l.quantity);
      if (!item || quantity < 1) continue;
      lines.push({ productId: item.erpProductId, name: item.name, quantity: Math.min(quantity, 500), unitPrice: item.price });
    }
  }
  if (!lines.length) return { ok: false, error: "Add at least one item." };
  if (!input.costCentre) return { ok: false, error: "Choose a cost centre." };
  if (input.deliverTo.length < 3) return { ok: false, error: "Tell us where to deliver." };
  if (input.reason.length < 3) return { ok: false, error: "Add a short reason for the approver." };
  // A company that wants VAT invoices pays 16% on top of store prices; a quotation is taken as Deed priced it.
  const vatAmount = quoted === null && org.vatInvoices ? linesVat(lines) : 0;
  const total = quoted ?? lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0) + vatAmount;
  // Routed by amount like any request: a quotation is priced, not off-catalogue guesswork.
  const preview = await routePreview(s, total, input.costCentre);
  const gap = preview.route.find((r) => !r.approverId);
  if (gap) return { ok: false, error: gapMessage(gap, can(s.user.roles, "admin")) };

  // Numbers run per organisation (PR-0401, PR-0402, …). Two people submitting at
  // the same moment can pick the same number; the unique index catches it and we retry.
  let number = "";
  let created!: PurchaseRequest;
  for (let attempt = 0; ; attempt++) {
    const count = await db.purchaseRequest.count({ where: { organisationId: org.id } });
    number = `PR-${String(400 + count + 1 + attempt).padStart(4, "0")}`;
    try {
      created = await db.purchaseRequest.create({
        data: {
          organisationId: org.id,
          number,
          requesterId: s.user.id,
          reason: input.reason.slice(0, 300),
          costCentre: input.costCentre,
          neededBy: input.neededBy ? new Date(input.neededBy) : null,
          deliverTo: input.deliverTo.slice(0, 200),
          lines: lines as unknown as Prisma.InputJsonValue,
          total,
          vatAmount,
          route: preview.route as unknown as Prisma.InputJsonValue,
          paymentMethod: preview.upfront ? "upfront" : "company_credit",
          creditWithin: preview.creditWithin,
          creditShortfall: preview.shortfall,
          quotationNumber: input.quotationNumber ?? null,
        },
      });
      break;
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002" || attempt >= 4) throw e;
    }
  }
  // Remember a new delivery address so the next request offers it.
  const deliverTo = input.deliverTo.slice(0, 200);
  if (!(await db.businessAddress.findFirst({ where: { organisationId: org.id, address: deliverTo } }))) {
    await db.businessAddress.create({ data: { organisationId: org.id, label: deliverTo.split(",")[0]!.slice(0, 40), address: deliverTo } });
  }
  // The company's only approver signs their own request (routing.ts): approve it now, so it
  // doesn't sit in their own queue. Without the second factor, or if the ERP can't take the
  // order, it stays pending and they approve it under Approvals.
  if (preview.route.length === 1 && preview.route[0]!.own && preview.route[0]!.approverId === s.user.id && secondFactorDone(s)) {
    // The request is saved either way: an ERP hiccup here must not lose it.
    const r = await approveAndMaybeOrder(s, created, preview.route, 0, "Approved on submitting, as the company's only approver").catch(() => null);
    if (r?.ok && r.ordered) return { ok: true, number, ordered: r.ordered, ...(r.orderStatus ? { orderStatus: r.orderStatus } : {}) };
  }
  return { ok: true, number };
}

export type DecisionResult = { ok: true; ordered?: string; orderStatus?: OrderStatus } | { ok: false; error: string };

/**
 * Approve, decline or ask. Only the approver at the current step may decide,
 * and only in a session that passed the second factor (§9). Never the requester,
 * except a company's only approver signing their own request (routing.ts).
 */
export async function decide(s: BizSession, requestId: string, decision: "approve" | "decline" | "ask", note?: string): Promise<DecisionResult> {
  if (!can(s.user.roles, "approve")) return { ok: false, error: "Your role can't approve purchases." };
  if (!secondFactorDone(s)) return { ok: false, error: "Approvals need your authenticator code. Sign in again to continue." };
  const req = await db.purchaseRequest.findFirst({ where: { id: requestId, organisationId: s.user.organisationId } });
  if (!req || req.state !== "pending") return { ok: false, error: "This request isn't waiting for approval." };
  const route = req.route as unknown as RouteStep[];
  const i = currentStep(route);
  const step = route[i];
  // Nobody approves their own request, unless the route says they are the company's only approver.
  if (req.requesterId === s.user.id && !(step?.own && step.approverId === s.user.id)) return { ok: false, error: "You can't approve your own request." };
  if (!step || step.approverId !== s.user.id) return { ok: false, error: `This step is for ${step?.approverName ?? "another approver"} (${step?.position}).` };

  if (decision === "approve") return approveAndMaybeOrder(s, req, route, i, note);
  route[i] = { ...step, status: decision === "decline" ? "declined" : "asked", by: s.user.name, at: new Date().toISOString(), note: note?.slice(0, 300) };
  await db.purchaseRequest.update({ where: { id: req.id }, data: { route: route as unknown as Prisma.InputJsonValue, state: decision === "decline" ? "declined" : req.state } });
  return { ok: true };
}

/**
 * Marks step `i` approved by the signed-in user. When that was the last step the
 * order is placed in the ERP; if the ERP can't take it, nothing is saved.
 */
async function approveAndMaybeOrder(s: BizSession, req: PurchaseRequest, route: RouteStep[], i: number, note?: string): Promise<DecisionResult> {
  const step = route[i]!;
  const at = new Date().toISOString();
  route[i] = { ...step, status: "approved", by: s.user.name, at, note: note?.slice(0, 300) };
  let state = req.state;
  let orderNumber: string | undefined;
  let erpOrderId: string | undefined;
  let paymentMethod = req.paymentMethod;
  let orderStatus: OrderStatus | undefined;
  if (currentStep(route) === -1) {
    const lines = req.lines as unknown as RequestLine[];
    // Payment is decided now, not when the request was raised: a credit line granted meanwhile applies.
    const company = await getCompany(s.user.organisation.erpCompanyId!);
    const method = paysUpfront(company) ? "upfront" : "company_credit";
    // Who asked, who approved and when, where and by when: the ERP fills the quotation's contact, reference and notes from these.
    const requester = await db.businessUser.findUnique({ where: { id: req.requesterId }, select: { name: true, email: true, phone: true, title: true } });
    let o: Awaited<ReturnType<typeof createBusinessOrder>>;
    try {
      o = await createBusinessOrder(s.user.organisation.erpCompanyId!, method, {
        requestNumber: req.number,
        costCentre: req.costCentre,
        lines,
        total: req.total,
        deliverTo: req.deliverTo,
        reason: req.reason,
        ...(req.neededBy ? { neededBy: req.neededBy.toISOString().slice(0, 10) } : {}),
        ...(requester ? { requester: { name: requester.name, email: requester.email, phone: requester.phone, jobTitle: requester.title } } : {}),
        approver: { name: s.user.name, position: step.position ?? s.user.title ?? null, at },
        ...(req.quotationNumber ? { quotationNumber: req.quotationNumber } : {}),
        ...(req.vatAmount > 0 ? { vat: { rate: VAT_RATE, amount: req.vatAmount } } : {}),
      });
    } catch (e) {
      // Nothing is saved, so the approval can be given again once the ERP takes orders.
      if (e instanceof NotServedError) return { ok: false, error: "Deed can't receive business orders online yet. Your approval wasn't saved; call us and we'll place it." };
      throw e;
    }
    paymentMethod = method;
    state = "ordered";
    orderNumber = o.orderNumber;
    erpOrderId = o.erpOrderId;
    orderStatus = o.status;
  }
  await db.purchaseRequest.update({ where: { id: req.id }, data: { route: route as unknown as Prisma.InputJsonValue, state, ...(orderNumber ? { orderNumber, erpOrderId, paymentMethod } : {}) } });
  return { ok: true, ordered: orderNumber, ...(orderStatus ? { orderStatus } : {}) };
}
