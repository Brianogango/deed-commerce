import { NextResponse } from "next/server";

import { needsSecondFactor } from "@/lib/business/roles";
import { getBizSession, secondFactorDone } from "@/lib/business/session";
import { getCompanyRepairs } from "@/lib/erp/business";
import { portalLinkFor } from "@/lib/erp/repairs";

/**
 * Repairs → Open: a signed link into the ERP's page for one of the
 * organisation's repairs (quote, approval, payment). Made on click, never
 * cached, and only for a repair on the organisation's own list.
 */
export async function GET(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const back = new URL("/b/repairs", request.url);
  const s = await getBizSession();
  if (!s) return NextResponse.redirect(new URL("/b/sign-in", request.url), 303);
  const id = s.user.organisation.erpCompanyId;
  // Approving a repair quote spends company money: approvers, finance and administrators, past the second factor.
  if (!id || !needsSecondFactor(s.user.roles) || !secondFactorDone(s)) return NextResponse.redirect(back, 303);
  const number = decodeURIComponent((await params).number).slice(0, 40);
  const mine = (await getCompanyRepairs(id).catch(() => ({ jobs: [] }))).jobs.some((j) => j.number === number);
  if (!mine) return NextResponse.redirect(back, 303);
  try {
    const url = await portalLinkFor({ kind: "repair", ref: number, returnPath: "/b/repairs" });
    return NextResponse.redirect(new URL(url, request.url), 303);
  } catch (e) {
    console.error("[business] repair link failed", number, e);
    return NextResponse.redirect(back, 303);
  }
}
