import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";

/** Which products the signed-in customer has saved, so pre-rendered pages can show the heart filled. */
export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ signedIn: false, ids: [] }, { headers: { "Cache-Control": "private, no-store" } });
  const rows = await db.wishlistItem.findMany({ where: { customerId: session.customerId }, select: { erpProductId: true }, take: 200 });
  return Response.json({ signedIn: true, ids: rows.map((r) => r.erpProductId) }, { headers: { "Cache-Control": "private, no-store" } });
}
