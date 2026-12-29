import { site } from "./site";

/**
 * A redirect target on the address the customer's browser is really on.
 *
 * Behind Nginx the app listens on localhost, and in a route handler
 * `request.url` carries that inner address (http://localhost:3100/...). A
 * redirect built from it sent customers to "localhost" (the warranty
 * certificate link, Google sign-in, the language switch). The public host is
 * the one the proxy forwards in the Host header; without a usable one, the
 * store's own address (SITE_URL).
 */
export function publicUrl(path: string, request: Request): URL {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]!.trim().toLowerCase();
  const loopback = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(host);
  if (/^[a-z0-9.-]+(:\d+)?$/.test(host) && !(loopback && process.env.NODE_ENV === "production")) {
    const proto = (request.headers.get("x-forwarded-proto") ?? "").split(",")[0]!.trim() || (loopback ? "http" : "https");
    return new URL(path, `${proto === "http" ? "http" : "https"}://${host}`);
  }
  return new URL(path, site.url);
}
