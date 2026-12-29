import { NextResponse } from "next/server";

import { googleConfigured, googleStandIn, googleStart, GOOGLE_COOKIE } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/request";
import { publicUrl } from "@/lib/public-url";

/** "Continue with Google": off to Google's account picker (or the test site's stand-in). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  if (!googleConfigured()) {
    const to = googleStandIn() ? `/sign-in/google?next=${encodeURIComponent(next)}` : `/sign-in?next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(publicUrl(to, req), 303);
  }
  const { url: google, cookie } = googleStart(next);
  const res = NextResponse.redirect(google, 303);
  // Lax: Google sends the customer back with a top-level GET, which carries it.
  res.cookies.set(GOOGLE_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google", maxAge: 10 * 60 });
  return res;
}
