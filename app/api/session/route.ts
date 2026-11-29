import { getSession } from "@/lib/auth/session";
import { cartCount } from "@/lib/cart";

/**
 * Cart count and sign-in state for the nav (A1.1). Fetched by the browser so
 * every page can stay pre-built on the CDN.
 */
export async function GET() {
  const [session, count] = await Promise.all([getSession(), cartCount()]);
  return Response.json(
    { signedIn: Boolean(session), firstName: session?.customer.firstName ?? null, cartCount: count },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
