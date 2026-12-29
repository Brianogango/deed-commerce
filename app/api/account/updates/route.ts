import type { Prisma } from "@prisma/client";

import { getSession } from "@/lib/auth/session";
import { customerUpdates } from "@/lib/customer-updates";

export const dynamic = "force-dynamic";

/**
 * GET /api/account/updates?lang=sw — the signed-in customer's recent order and return updates
 * for the bell and the notices on the site. Nothing personal beyond their own order numbers;
 * a visitor who is not signed in gets { signedIn: false } and the site stops asking.
 */
export async function GET(req: Request) {
  const session = await getSession();
  const headers = { "Cache-Control": "private, no-store" };
  if (!session) return Response.json({ signedIn: false, items: [] }, { headers });
  const lang = new URL(req.url).searchParams.get("lang") === "sw" ? "sw" : "en";
  // The same scope as the account pages (lib/account.ts): everything once verified, otherwise only what this session placed.
  const orderWhere: Prisma.OrderWhereInput = { customerId: session.customerId, ...(session.fullAccess ? {} : { createdAt: { gte: session.createdAt } }) };
  const items = await customerUpdates(orderWhere, lang).catch(() => []);
  return Response.json({ signedIn: true, items }, { headers });
}
