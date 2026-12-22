import { describe, expect, it } from "vitest";

import nextConfig from "../next.config";

describe("security headers on every page", () => {
  it("sends HSTS, no framing, no <base> or plugins", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === "/:path*")!.headers;
    const get = (k: string) => all.find((h) => h.key === k)?.value ?? "";
    expect(get("Strict-Transport-Security")).toMatch(/max-age=31536000/);
    expect(get("X-Frame-Options")).toBe("DENY");
    expect(get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(get("Content-Security-Policy")).toContain("base-uri 'self'");
    expect(get("Content-Security-Policy")).toContain("object-src 'none'");
    // Nothing from another website: pictures, fonts, scripts and data come from the shop (or Deed's ERP).
    const csp = get("Content-Security-Policy")!;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("font-src 'self'");
    expect(csp).not.toMatch(/(img|script|connect|font|media)-src[^;]*https:(\s|;|$)/);
    expect(get("X-Content-Type-Options")).toBe("nosniff");
  });
});
