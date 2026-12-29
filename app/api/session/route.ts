import { getSession } from "@/lib/auth/session";
import { getBizSession, secondFactorDone } from "@/lib/business/session";
import { cartCount } from "@/lib/cart";
import { SHARED_SECONDS } from "@/lib/shared-briefly";

/**
 * Cart count and sign-in state for the nav (A1.1). Fetched by the browser so
 * every page can stay pre-built on the CDN. A Deed Business user is reported
 * too, so the shared header shows them signed in on the business portal, but
 * only once they are past the authenticator step: until then they are half
 * signed in, and a name in the header made the code page look like a dead end.
 */
export async function GET(request: Request) {
  // No cookie at all: nobody is signed in and there is no cart, so the answer is the same for every such
  // visitor (most first-time visitors). It is given without looking anything up, and X-Accel-Expires lets
  // our Nginx (scripts/nginx-page-cache.sh) answer the next ones itself for a few seconds; Nginx only does
  // that for requests that carry no cookie, and never passes this header on. Browsers still keep nothing.
  if (!request.headers.get("cookie")) {
    return Response.json(
      { signedIn: false, firstName: null, cartCount: 0, business: null },
      { headers: { "Cache-Control": "private, no-store", "X-Accel-Expires": SHARED_SECONDS } },
    );
  }
  const [session, count, biz] = await Promise.all([getSession(), cartCount(), getBizSession().catch(() => null)]);
  return Response.json(
    { signedIn: Boolean(session), firstName: session?.customer.firstName ?? null, cartCount: count, business: biz && secondFactorDone(biz) ? { firstName: biz.user.name.split(" ")[0] ?? null } : null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
