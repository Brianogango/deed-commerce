import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { LANG_COOKIE } from "@/lib/i18n/config";
import { SHARED_SECONDS } from "@/lib/shared-briefly";

/** Top-level pages of the business portal (app/b), as served at business.deed.africa/<page>. */
export const PORTAL_PAGES = [
  "approvals", "catalogues", "company", "credit", "devices", "orders", "profile", "quotations", "repairs", "requests", "settings", "statements",
  "forgot", "invite", "register", "reset", "security", "sign-in",
];

export function isPortalPath(pathname: string): boolean {
  const first = pathname.split("/")[1] ?? "";
  return first === "" || PORTAL_PAGES.includes(first);
}

/** The store's own origin (SITE_URL), unless it is this same business host. */
function storeOrigin(host: string): string | null {
  try {
    const store = new URL(process.env.SITE_URL ?? "");
    return store.host === host ? null : store.origin;
  } catch {
    return null;
  }
}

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
    if (/^\/(?:b(?:\/|$)|api\/|brand\/|fonts\/)/.test(url.pathname)) return NextResponse.next();
    // The portal shows the store's header and footer; their links (/c/laptops, /cart, /business)
    // are store pages, so they go to the store rather than to a missing /b page.
    const store = storeOrigin(host);
    if (store && !isPortalPath(url.pathname)) return NextResponse.redirect(`${store}${url.pathname}${url.search}`);
    url.pathname = `/b${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.rewrite(url);
  }
  // /sw/c/laptops?brand=hp: Kiswahili is in the address already; only the filtered page needs sending on.
  const swFiltered = filteredDepartment(url.pathname.replace(/^\/sw(?=\/)/, ""), url.search);
  if (swFiltered && url.pathname.startsWith("/sw/")) {
    url.pathname = `/sw${swFiltered}`;
    return sharedBriefly(NextResponse.rewrite(url));
  }
  if (NOT_STORE.test(url.pathname)) return NextResponse.next();
  const lang = request.cookies.get(LANG_COOKIE)?.value === "sw" ? "sw" : "en";
  const filtered = filteredDepartment(url.pathname, url.search);
  const path = filtered ?? url.pathname;
  url.pathname = `/${lang}${path === "/" ? "" : path}`;
  const res = NextResponse.rewrite(url);
  // The same address is English or Kiswahili by the shopper's cookie. The shop's own page cache keeps the
  // two apart (inside they are different pages, /en/… and /sw/…). A cache in FRONT of the shop (a CDN)
  // only sees the address, so it is told not to keep store pages: it would hand one language to everyone.
  // (Our own Nginx page cache, scripts/nginx-page-cache.sh, does look at the language cookie.)
  res.headers.set("CDN-Cache-Control", "no-store");
  return filtered ? sharedBriefly(res) : res;
}

/**
 * A filtered department (/c/laptops?brand=hp) is made per visit because it reads the address, but it shows
 * every visitor the same thing: it is the cached department page with a filter, and reads no cookie. The
 * menu's own links are such addresses, so they are among the busiest pages. X-Accel-Expires is a note to
 * our Nginx only (Nginx never passes it on to the browser): keep this answer for a few seconds.
 */
function sharedBriefly(res: NextResponse): NextResponse {
  res.headers.set("X-Accel-Expires", SHARED_SECONDS);
  return res;
}

/**
 * A department address that carries filters (/c/laptops?brand=hp) is served by the per-visit page
 * app/[lang]/cq/[department]; the plain address (/c/laptops) by the cached one. Returns the path to
 * serve instead, or null when the address is not a filtered department.
 */
export function filteredDepartment(pathname: string, search: string): string | null {
  const m = /^\/c\/([^/]+)\/?$/.exec(pathname);
  // A bare "?" or tracking tags alone (utm_…, fbclid, gclid) filter nothing: the cached page serves them.
  if (!m || !hasFilters(search)) return null;
  return `/cq/${m[1]}`;
}

const NOT_FILTERS = /^(?:utm_[a-z]+|fbclid|gclid|gbraid|wbraid|msclkid|ref|_rsc)$/i;
function hasFilters(search: string): boolean {
  for (const key of new URLSearchParams(search).keys()) if (!NOT_FILTERS.test(key)) return true;
  return false;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|icons.svg|apple-icon.png|brand/|fonts/|sample/|standin/|scenes/).*)"],
};
