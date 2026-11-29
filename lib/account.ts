import "server-only";

import type { Prisma } from "@prisma/client";

import { requireSession } from "./auth/session";
import { db } from "./db";
import { warrantyFor } from "./warranty";

/** The orders a session may see: everything once verified, otherwise only what it placed itself (§9). */
export async function accountScope(next: string) {
  const session = await requireSession(next);
  const orderWhere: Prisma.OrderWhereInput = {
    customerId: session.customerId,
    ...(session.fullAccess ? {} : { createdAt: { gte: session.createdAt } }),
  };
  return { session, orderWhere };
}


const HANDED_OVER = ["COLLECTED", "DELIVERED"] as const;
const NOT_OWNED = ["CANCELLED", "PAYMENT_EXPIRED", "REFUNDED", "AWAITING_PAYMENT", "CLOSED", "DECLINED", "UNAVAILABLE"] as const;

/**
 * Everything the customer owns from Deed through this store (A3.4, A3.5).
 * In-store purchases join when the ERP exposes the customer's serials
 * (an endpoint still to agree; see docs/erp-api-contract.md).
 */
export async function ownedItems(orderWhere: Prisma.OrderWhereInput) {
  const orders = await db.order.findMany({
    where: { ...orderWhere, paidAt: { not: null }, state: { notIn: [...NOT_OWNED] } },
    orderBy: { paidAt: "desc" },
    include: { items: true, events: { where: { state: { in: [...HANDED_OVER] } }, orderBy: { occurredAt: "asc" }, take: 1 } },
  });
  return orders.flatMap((o) =>
    o.items.map((item) => {
      const handedOverAt = o.events[0]?.occurredAt ?? null;
      return { item, order: o, handedOverAt, warranty: warrantyFor(item, handedOverAt) };
    }),
  );
}
