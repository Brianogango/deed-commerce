import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/erp/client";
import { listRepairs, type PortalKind, portalLinkFor } from "@/lib/erp/repairs";
import { safeReturnPath, whatsappLink } from "@/lib/site";

const KINDS: PortalKind[] = ["repair", "repair_new", "repair_track", "warranty"];

/**
 * Opens a Deed page in the ERP (the ↗ items: repairs, warranty), already
 * signed in (A3.9): the store asks the ERP for a short-lived signed link for
 * this customer and sends them there. Links are made on click, never cached.
 * Signed out (or on a possibly recycled number, §9) the ERP page asks for the
 * phone number and reference itself.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("to") as PortalKind;
  if (!KINDS.includes(kind)) return NextResponse.redirect(new URL("/repairs", url), 303);
  const ref = url.searchParams.get("ref")?.slice(0, 60) || undefined;
  const serial = url.searchParams.get("serial")?.slice(0, 80) || undefined;
  const back = kind === "repair_new" || kind === "repair_track" ? safeReturnPath(url.searchParams.get("back"), "/account/repairs") : kind === "warranty" ? "/account/warranty" : "/account/repairs";

  const session = await getSession();
  // A specific repair or warranty is account data: sign in first.
  if ((kind === "repair" || kind === "warranty") && !session) return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(back)}`, url), 303);
  const phone = session?.fullAccess ? (session.customer.phone ?? undefined) : undefined;
  // Signed in, "track a repair" is the account's own repairs list; signed out, the store's own track page
  // (job number + phone), so nobody is sent to WhatsApp just to ask where a repair is.
  if (kind === "repair_track") return NextResponse.redirect(new URL(session ? "/account/repairs" : "/repairs/track", url), 303);

  try {
    if (kind === "repair") {
      // Only this customer's own repair.
      const mine = phone ? (await listRepairs(phone)).some((r) => r.number === ref) : false;
      if (!mine) return NextResponse.redirect(new URL(session?.fullAccess ? "/account/repairs" : "/account/verify?next=/account/repairs", url), 303);
    }
    // A warranty certificate names the buyer: only for the verified number that bought it. The ERP
    // matches the serial to that number; without one it would open any serial's certificate.
    if (kind === "warranty" && !phone) {
      const to = !session?.fullAccess ? "/account/verify?next=/account/warranty" : `/account/security/phone?next=${encodeURIComponent("/account/warranty")}`;
      return NextResponse.redirect(new URL(to, url), 303);
    }
    const target = new URL(await portalLinkFor({ kind, customerPhone: phone, ref, serial, returnPath: back }), url);
    if (!isMockMode() && (target.hostname === "test-erp.deed.co.ke" || process.env.ERP_PORTAL_CHECK === "1")) {
      // Never consume or forward a single-use link while checking the gateway.
      const gate = await fetch(new URL("/", target.origin), {
        method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(2500),
      });
      if ([401, 403].includes(gate.status) || gate.status >= 500) throw new Error("Portal unavailable");
    }
    return NextResponse.redirect(target, 303);
  } catch {
    console.warn(JSON.stringify({ event: "erp.portal.unavailable", kind }));
    if (session?.fullAccess && kind === "repair_new") {
      return NextResponse.redirect(new URL("/account/support/new?repair=1", url), 303);
    }
    return NextResponse.redirect(whatsappLink(kind === "warranty" ? "Hello Deed, I need help with a warranty." : "Hello Deed, I need help with a repair."), 303);
  }
}
