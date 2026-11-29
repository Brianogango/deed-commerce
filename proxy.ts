import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * business.deed.africa (A4) serves the business portal, which lives under /b.
 * Only requests to a business.* host reach this proxy (see the matcher), so the
 * store's own pages stay on the CDN untouched.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  if (url.pathname.startsWith("/b") || url.pathname.startsWith("/api/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/fonts/")) return NextResponse.next();
  url.pathname = `/b${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)",
      has: [{ type: "host", value: "business\\..*" }],
    },
  ],
};
