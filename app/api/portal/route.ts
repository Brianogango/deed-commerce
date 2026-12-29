import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/erp/client";
import { listRepairs, type PortalKind, portalLinkFor } from "@/lib/erp/repairs";
import { portalLink, safeReturnPath, whatsappLink } from "@/lib/site";
import { publicUrl } from "@/lib/public-url";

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
  if (!KINDS.includes(kind)) return NextResponse.redirect(publicUrl("/repairs", request), 303);
  const ref = url.searchParams.get("ref")?.slice(0, 60) || undefined;
  const serial = url.searchParams.get("serial")?.slice(0, 80) || undefined;
  const back = kind === "repair_new" || kind === "repair_track" ? safeReturnPath(url.searchParams.get("back"), "/account/repairs") : kind === "warranty" ? "/account/warranty" : "/account/repairs";

  const session = await getSession();
  // A specific repair or warranty is account data: sign in first.
  if ((kind === "repair" || kind === "warranty") && !session) return NextResponse.redirect(publicUrl(`/sign-in?next=${encodeURIComponent(back)}`, request), 303);
  const phone = session?.fullAccess ? (session.customer.phone ?? undefined) : undefined;
  // Signed in, "track a repair" is the account's own repairs list; signed out, the store's own track page
  // (job number + phone), so nobody is sent to WhatsApp just to ask where a repair is.
  if (kind === "repair_track") return NextResponse.redirect(publicUrl(session ? "/account/repairs" : "/repairs/track", request), 303);

  try {
    if (kind === "repair") {
      // Only this customer's own repair.
      const mine = phone ? (await listRepairs(phone)).some((r) => r.number === ref) : false;
      if (!mine) return NextResponse.redirect(publicUrl(session?.fullAccess ? "/account/repairs" : "/account/verify?next=/account/repairs", request), 303);
    }
    // A warranty certificate names the buyer: only for the verified number that bought it. The ERP
    // matches the serial to that number; without one it would open any serial's certificate.
    if (kind === "warranty" && !phone) {
      const to = !session?.fullAccess ? "/account/verify?next=/account/warranty" : `/account/security/phone?next=${encodeURIComponent("/account/warranty")}`;
      return NextResponse.redirect(publicUrl(to, request), 303);
    }
    return NextResponse.redirect(publicUrl(await portalLinkFor({ kind, customerPhone: phone, ref, serial, returnPath: back }), request), 303);
  } catch (err) {
    console.error("[portal] could not get a link", err);
    // No certificate to open (not issued yet, or not this customer's): say so on the warranty page,
    // not a WhatsApp message about a repair.
    if (kind === "warranty") return NextResponse.redirect(publicUrl("/account/warranty?certificate=unavailable", request), 303);
    // The ERP's plain page, else WhatsApp: the customer can still get help.
    const plain = isMockMode() ? null : portalLink(kind === "repair" && ref ? `/repair/${encodeURIComponent(ref)}` : "/repair/new");
    return NextResponse.redirect(plain ?? whatsappLink(`Hello Deed, I need help with a repair${ref ? ` (${ref})` : ""}${serial ? `, serial ending ${serial.slice(-4)}` : ""}.`), 303);
  }
}
