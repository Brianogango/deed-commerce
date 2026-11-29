import "server-only";

import type { Prisma } from "@prisma/client";

import { requireSession } from "./auth/session";

/** The orders a session may see: everything once verified, otherwise only what it placed itself (§9). */
export async function accountScope(next: string) {
  const session = await requireSession(next);
  const orderWhere: Prisma.OrderWhereInput = {
    customerId: session.customerId,
    ...(session.fullAccess ? {} : { createdAt: { gte: session.createdAt } }),
  };
  return { session, orderWhere };
}
