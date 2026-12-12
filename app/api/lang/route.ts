import { NextResponse } from "next/server";

import { safeNext } from "@/lib/auth/request";
import { isLang, LANG_COOKIE, localePath } from "@/lib/i18n/config";

/** Language switcher: remembers the choice for a year and opens the same page (from ?path= or the referrer) in that language. */
export function GET(request: Request) {
  const url = new URL(request.url);
  const to = url.searchParams.get("to");
  // The page to reopen: ?path=, else the page the link was on (same site only).
  let raw = url.searchParams.get("path");
  if (raw === null) {
    try {
      const ref = new URL(request.headers.get("referer") ?? "");
      raw = ref.host === url.host ? ref.pathname + ref.search : "/";
    } catch {
      raw = "/";
    }
  }
  // Only paths on this site, never another host.
  const path = safeNext(raw, "/").replace(/^\/(sw|en)(?=\/|$)/, "") || "/";
  if (!isLang(to)) return NextResponse.redirect(new URL("/", url));
  const res = NextResponse.redirect(new URL(localePath(to, path), url), 303);
  res.cookies.set(LANG_COOKIE, to, { path: "/", maxAge: 365 * 86_400, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  return res;
}
