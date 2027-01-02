import "server-only";

import type { Prisma, RefundStatus, ReturnState } from "@prisma/client";

import { db } from "./db";
import { paidBy } from "./orders";
import { getProduct } from "./erp/client";
import { createErpReturn, ErpCommerceError } from "./erp/commerce";
import type { ErpReturnEvent } from "./erp/commerce-types";
import { needsFinanceApproval, REASONS, type Resolution, type ReturnReason, returnEligibility } from "./return-rules";
import { loadStoreProfile } from "./store-profile";

/**
 * Returns (A3.3, §8). Returns and refunds work per line, so a partial return
 * never refunds the whole order (§7). Sending creates an ERP return order; the
 * ERP's After-sales team approves, receives and processes it, and this site
 * only shows its state.
 */

export async function loadReturnable(orderWhere: Prisma.OrderWhereInput, number: string) {
  const order = await db.order.findFirst({
    where: { ...orderWhere, number },
    include: {
      items: { include: { returnLines: { include: { returnRequest: true } } } },
      events: { where: { state: { in: ["COLLECTED", "DELIVERED"] } }, orderBy: { occurredAt: "asc" }, take: 1 },
      payments: { where: { status: "BOOKED" }, take: 1 },
    },
  });
  if (!order) return null;
  await loadStoreProfile();
  const handedOverAt = order.events[0]?.occurredAt ?? null;
  const lines = await Promise.all(
    order.items.map(async (item) => {
      const product = await getProduct(item.erpProductId).catch(() => null);
      const isSoftware = product?.departmentSlug === "software";
      const open = item.returnLines.filter((l) => l.returnRequest.state !== "DECLINED").reduce((n, l) => n + l.quantity, 0);
      const maxQty = Math.max(0, item.quantity - open);
      const eligibility = returnEligibility({ sellingMode: item.sellingMode, isSoftware }, handedOverAt, new Date(), order.createdAt);
      return { item, isSoftware, maxQty, eligibility: maxQty === 0 ? { ...eligibility, eligible: false, why: "Already being returned." } : eligibility };
    }),
  );
  // Card orders are refunded to the card through the provider (§6); M-Pesa orders to the paying number.
  const paid = await paidBy(order.id);
  return { order, handedOverAt, lines, refundPhone: paid.phone ?? order.payments[0]?.phone ?? order.contactPhone, paidByCard: paid.method === "card", cardLabel: paid.label };
}

export interface ReturnInput {
  lines: { itemId: string; quantity: number }[];
  reason: ReturnReason;
  resolution: Resolution;
  note?: string;
  photoUrls?: string[];
}

export type CreateReturnResult = { ok: true; returnId: string } | { ok: false; error: string };

export async function createReturn(orderWhere: Prisma.OrderWhereInput, customerId: string, number: string, input: ReturnInput): Promise<CreateReturnResult> {
  const data = await loadReturnable(orderWhere, number);
  if (!data) return { ok: false, error: "We can't find that order on your account." };
  if (!data.order.erpSaleOrderId) return { ok: false, error: "This order can't be returned online. Contact us and we'll help." };
  if (!input.lines.length) return { ok: false, error: "Choose what you're returning." };

  const chosen = [];
  for (const l of input.lines) {
    const line = data.lines.find((x) => x.item.id === l.itemId);
    if (!line || !line.eligibility.eligible) return { ok: false, error: `${line?.item.name ?? "That item"} can't be returned: ${line?.eligibility.why ?? "not on this order"}` };
    if (!line.eligibility.reasons.includes(input.reason)) return { ok: false, error: `${line.item.name} can be returned only if it's ${line.eligibility.reasons.map((r) => REASONS[r].label.toLowerCase()).join(" or ")}.` };
    const quantity = Math.min(line.maxQty, Math.max(1, Math.floor(l.quantity)));
    chosen.push({ line, quantity });
  }
  const refundAmount = input.resolution === "refund" ? chosen.reduce((n, c) => n + c.line.item.unitPrice * c.quantity, 0) : 0;
  const condition = REASONS[input.reason].condition;

  let ref;
  try {
    ref = await createErpReturn({
      erpOrderId: data.order.erpSaleOrderId,
      storeOrderNumber: data.order.number,
      lines: chosen.map((c) => ({ productId: c.line.item.erpProductId, unitId: c.line.item.erpUnitId ?? undefined, quantity: c.quantity, condition })),
      reason: input.reason,
      preferredResolution: input.resolution,
      refundPhone: data.refundPhone,
      refundAmount,
      note: input.note?.slice(0, 1000),
      photoUrls: input.photoUrls ?? [],
    });
  } catch (err) {
    if (err instanceof ErpCommerceError) return { ok: false, error: "We can't reach our after-sales system right now. Nothing was sent; try again in a few minutes." };
    throw err;
  }

  const financeNeeded = needsFinanceApproval(refundAmount);
  const created = await db.returnRequest.create({
    data: {
      orderId: data.order.id,
      customerId,
      number: ref.number,
      erpReturnId: ref.returnId,
      syncStatus: "SYNCED",
      reason: input.reason,
      preferredResolution: input.resolution,
      refundPhone: input.resolution === "refund" ? data.refundPhone : null,
      refundAmount: input.resolution === "refund" ? refundAmount : null,
      refundStatus: input.resolution === "refund" ? (financeNeeded ? "AWAITING_APPROVAL" : "NOT_DUE") : "NOT_DUE",
      needsFinanceApproval: financeNeeded,
      lines: { create: chosen.map((c) => ({ orderItemId: c.line.item.id, quantity: c.quantity, reason: input.reason, condition, photoUrls: input.photoUrls ?? [] })) },
    },
  });
  await db.order.update({ where: { id: data.order.id }, data: { state: "RETURN_REQUESTED" } });
  await db.orderEvent.create({ data: { orderId: data.order.id, state: "RETURN_REQUESTED", note: `Return ${ref.number} requested`, occurredAt: new Date() } });
  return { ok: true, returnId: created.id };
}

const RETURN_STATE: Record<ErpReturnEvent["state"], ReturnState> = {
  requested: "REQUESTED",
  approved: "APPROVED",
  received: "RECEIVED",
  refunded: "REFUNDED",
  replaced: "REPLACED",
  declined: "DECLINED",
};
const REFUND_STATUS: Record<NonNullable<ErpReturnEvent["refundStatus"]>, RefundStatus> = {
  awaiting_approval: "AWAITING_APPROVAL",
  approved: "APPROVED",
  sent: "SENT",
  completed: "COMPLETED",
};

/** Return progress from the ERP (refund.completed and return updates). */
export async function applyReturnEvent(e: ErpReturnEvent): Promise<boolean> {
  const r = await db.returnRequest.findUnique({ where: { erpReturnId: e.returnId }, include: { order: { include: { items: true } }, lines: true } });
  if (!r) return false;
  await db.returnRequest.update({
    where: { id: r.id },
    data: {
      state: RETURN_STATE[e.state],
      ...(e.refundStatus ? { refundStatus: REFUND_STATUS[e.refundStatus] } : {}),
      ...(e.creditNote ? { creditNote: e.creditNote } : {}),
    },
  });
  if (e.state === "refunded") {
    for (const l of r.lines) await db.orderItem.update({ where: { id: l.orderItemId }, data: { refundedQuantity: { increment: l.quantity } } });
    const items = await db.orderItem.findMany({ where: { orderId: r.orderId } });
    const all = items.every((i) => i.refundedQuantity >= i.quantity);
    const state = all ? "REFUNDED" : "PARTLY_REFUNDED";
    await db.order.update({ where: { id: r.orderId }, data: { state } });
    await db.orderEvent.create({ data: { orderId: r.orderId, state, note: `Return ${r.number}: refunded to ${(await paidBy(r.orderId)).label}`, occurredAt: new Date() } });
  } else if (e.state === "replaced" || e.state === "declined") {
    await db.order.update({ where: { id: r.orderId }, data: { state: "COMPLETED" } });
  }
  return true;
}
