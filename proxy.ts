import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { LANG_COOKIE } from "@/lib/i18n/config";

/** Addresses that aren't store pages: left alone by the language rewrite. */
const NOT_STORE = /^\/(?:sw(?:\/|$)|en(?:\/|$)|api\/|b(?:\/|$)|erp-portal\/|_next\/|feeds\/|brand\/|fonts\/|sample\/|standin\/|(?:llms\.txt|robots\.txt|sitemap\.xml|indexnow-key\.txt|icon\.png|icons\.svg|apple-icon\.png|favicon\.ico)$)/;

/**
 * Two jobs:
 * - business.deed.africa (A4) serves the business portal, which lives under /b.
 * - Kiswahili (Phase 4): store pages live in app/[lang]. A plain address is
 *   English, or Kiswahili when the shopper chose it (cookie); /sw/... is always
 *   Kiswahili, and /en/... redirects to the plain address (next.config).
 *   This is done here rather than as a next.config rewrite because a config
 *   rewrite drops the query from what the router is told, so client-side
 *   navigation reused one cached page for every ?item=, ?q= and filter.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const host = request.headers.get("host") ?? "";
  if (/^business\./.test(host)) {
    if (url.pathname.startsWith("/b") || url.pathname.startsWith("/api/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/fonts/")) return NextResponse.next();
    url.pathname = `/b${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.rewrite(url);
  }
  if (NOT_STORE.test(url.pathname)) return NextResponse.next();
  const lang = request.cookies.get(LANG_COOKIE)?.value === "sw" ? "sw" : "en";
  url.pathname = `/${lang}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|icons.svg|apple-icon.png|brand/|fonts/|sample/|standin/|scenes/).*)"],
};
