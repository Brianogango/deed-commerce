import "server-only";

import type { Prisma } from "@prisma/client";

import { db } from "./db";
import { type CustomerUpdate, orderUpdateHref, orderUpdateText, returnUpdateText } from "./order-updates";

const WINDOW_DAYS = 30;

/**
 * The customer's recent updates, newest first: every change to their orders and returns in
 * the last 30 days that tells them something (lib/order-updates.ts). `orderWhere` is the
 * session's scope, so a recycled phone number never shows a previous owner's orders.
 */
export async function customerUpdates(orderWhere: Prisma.OrderWhereInput, lang: "en" | "sw", limit = 20): Promise<CustomerUpdate[]> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
  const [events, returns] = await Promise.all([
    db.orderEvent.findMany({
      where: { order: orderWhere, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: limit * 2,
      select: { id: true, state: true, createdAt: true, order: { select: { number: true } } },
    }),
    db.returnRequest.findMany({
      where: { order: orderWhere, updatedAt: { gte: since }, state: { not: "REQUESTED" } },
      orderBy: { updatedAt: "desc" },
      take: limit,
      select: { id: true, number: true, state: true, updatedAt: true },
    }),
  ]);
  const out: CustomerUpdate[] = [];
  for (const e of events) {
    const text = orderUpdateText(e.state, e.order.number, lang);
    if (text) out.push({ id: `order:${e.id}`, at: e.createdAt.toISOString(), text, href: orderUpdateHref(e.state, e.order.number) });
  }
  for (const r of returns) {
    const text = returnUpdateText(r.state, r.number ?? "", lang);
    if (text) out.push({ id: `return:${r.id}:${r.state}`, at: r.updatedAt.toISOString(), text: text.replace(/\s{2,}/g, " "), href: `/account/returns/${r.id}` });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
