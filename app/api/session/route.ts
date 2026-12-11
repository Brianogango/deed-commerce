import { getSession } from "@/lib/auth/session";
import { getBizSession } from "@/lib/business/session";
import { cartCount } from "@/lib/cart";

/**
 * Cart count and sign-in state for the nav (A1.1). Fetched by the browser so
 * every page can stay pre-built on the CDN. A Deed Business user is reported
 * too, so the shared header shows them signed in on the business portal.
 */
export async function GET() {
  const [session, count, biz] = await Promise.all([getSession(), cartCount(), getBizSession().catch(() => null)]);
  return Response.json(
    { signedIn: Boolean(session), firstName: session?.customer.firstName ?? null, cartCount: count, business: biz ? { firstName: biz.user.name.split(" ")[0] ?? null } : null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
