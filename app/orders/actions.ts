"use server";

import { revalidatePath } from "next/cache";

import { accountScope } from "@/lib/account";
import { reissueCollectionCode } from "@/lib/agents";
import { db } from "@/lib/db";

/** §9: the customer can request a new code by SMS, which cancels the old one. */
export async function newCollectionCodeAction(number: string): Promise<{ ok: boolean }> {
  const { orderWhere } = await accountScope(`/orders/${number}`);
  const order = await db.order.findFirst({ where: { ...orderWhere, number } });
  if (!order) return { ok: false };
  const ok = await reissueCollectionCode(order.id);
  revalidatePath(`/orders/${number}`);
  return { ok };
}
