import type { NextConfig } from "next";

// Product photos come from the ERP. Allow its host (and an optional CDN) for next/image.
const imageHosts = [process.env.ERP_BASE_URL, process.env.ERP_IMAGE_BASE_URL]
  .filter((v): v is string => Boolean(v))
  .map((u) => new URL(u));

/** frame-src for the CSP: the card provider's payment form hosts (CARD_PROVIDER_HOSTS), else nothing. */
function cardFrameSrc(): string {
  const hosts = (process.env.CARD_PROVIDER_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter((h) => /^[a-z0-9.-]+$/.test(h));
  return hosts.length ? `frame-src ${hosts.map((h) => `https://${h}`).join(" ")}` : "frame-src 'none'";
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Pages that read the ERP are made one at a time at build: the first fetch of the catalogue and menu is
  // cached and every later page reuses it. Parallel workers each asked the ERP at once, past its
  // per-key request limit (429) and its patience (504), and the build failed.
  experimental: {
    cpus: 1,
    staticGenerationMaxConcurrency: 1,
    staticGenerationRetryCount: 3,
    // A page the browser fetched ahead is reused for at most 30 seconds (Next.js: 5 minutes), so a price
    // changed in the ERP shows while someone is clicking around too.
    staleTimes: { dynamic: 0, static: 30 },
  },
  // Development only: lets a phone on the same Wi-Fi use `next dev` at http://<computer's address>:3000.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: imageHosts.map((u) => ({
      protocol: u.protocol.replace(":", "") as "http" | "https",
      hostname: u.hostname,
    })),
  },
  async redirects() {
    // English has one address: /en/... goes to the plain one.
    return [
      { source: "/en", destination: "/", permanent: true },
      // Typed addresses people try: one place to reach Deed.
      { source: "/contact", destination: "/help#contact", permanent: true },
      { source: "/contact-us", destination: "/help#contact", permanent: true },
      { source: "/en/:path*", destination: "/:path*", permanent: true },
    ];
  },
  async headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      // No other site may show the shop inside a frame: stops click-jacking of signed-in actions
      // (checkout, account security, deleting the account). Nothing legitimately frames the shop.
      { key: "X-Frame-Options", value: "DENY" },
      // Also: no <base> tag can redirect the page's links, no plugins, and on the live site every
      // request goes over HTTPS. Everything a page loads comes from the shop itself (or Deed's ERP,
      // for pictures): a shopper's browser never contacts another website, so their address isn't
      // shared with anyone. Inline scripts stay allowed (Next.js needs them without per-request
      // nonces) but no script from another site can run. Paying by card is a normal page change to
      // Pesapal, which this doesn't restrict.
      {
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "object-src 'none'",
          process.env.NODE_ENV === "production" ? "script-src 'self' 'unsafe-inline'" : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
          "style-src 'self' 'unsafe-inline'",
          ["img-src 'self' data: blob:", ...imageHosts.map((u) => u.origin)].join(" "),
          "font-src 'self'",
          "connect-src 'self'",
          "media-src 'self'",
          // Only the card provider's payment form may be framed (the shop's card page shows it inside a frame).
          cardFrameSrc(),
          "worker-src 'self'",
          "manifest-src 'self'",
          ...(process.env.NODE_ENV === "production" ? ["upgrade-insecure-requests"] : []),
        ].join("; "),
      },
      // HTTPS only: after one visit the browser refuses a plain-HTTP connection to the shop for a
      // year, so a hostile Wi-Fi network can't downgrade it. Browsers ignore it over HTTP.
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
    ];
    // Staging stays out of search engines until launch (Phase 0 checklist, item 3).
    if (process.env.SITE_ENV !== "production" && process.env.ALLOW_INDEXING !== "true") {
      headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
    }
    return [
      { source: "/:path*", headers },
      // Pesapal's return lands inside the frame on the shop's own card page: this one page may be framed by the
      // shop itself (still by no other site), so it can lift the customer out to the order's status page.
      {
        source: "/api/card-return/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
