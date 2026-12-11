import { readdirSync } from "node:fs";
import { join } from "node:path";

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isPortalPath, PORTAL_PAGES, proxy } from "@/proxy";

const portalDirs = ["(auth)", "(portal)"].flatMap((g) =>
  readdirSync(join(__dirname, "../app/b", g), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name),
);

function at(url: string) {
  const u = new URL(url);
  return proxy(new NextRequest(url, { headers: { host: u.host } }));
}

describe("business portal inside the store", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lists every portal page", () => {
    expect([...PORTAL_PAGES].sort()).toEqual([...portalDirs].sort());
    expect(isPortalPath("/")).toBe(true);
    expect(isPortalPath("/requests/new")).toBe(true);
    expect(isPortalPath("/c/laptops")).toBe(false);
  });

  it("serves portal pages on the business host", () => {
    vi.stubEnv("SITE_URL", "https://deed.africa");
    const res = at("https://business.deed.africa/approvals");
    expect(res.headers.get("x-middleware-rewrite")).toBe("https://business.deed.africa/b/approvals");
    expect(at("https://business.deed.africa/b/requests").headers.get("x-middleware-next")).toBe("1");
  });

  it("sends store links from the shared header to the store", () => {
    vi.stubEnv("SITE_URL", "https://deed.africa");
    const res = at("https://business.deed.africa/c/laptops?brand=dell");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://deed.africa/c/laptops?brand=dell");
    expect(at("https://business.deed.africa/business").headers.get("location")).toBe("https://deed.africa/business");
  });

  it("doesn't redirect to itself when the store address is the business host", () => {
    vi.stubEnv("SITE_URL", "https://business.deed.africa");
    expect(at("https://business.deed.africa/cart").headers.get("x-middleware-rewrite")).toBe("https://business.deed.africa/b/cart");
  });
});

describe("the shared header's account link", async () => {
  const { accountLink } = await import("@/components/header/islands");
  const biz = { firstName: "Achieng" };

  it("shows the business account in the portal, not Sign in", () => {
    expect(accountLink({ signedIn: false, firstName: null, business: biz }, "/b/requests")).toEqual({ href: "/b", name: "Achieng", business: true });
    expect(accountLink({ signedIn: false, firstName: null, business: biz }, "/c/laptops")?.href).toBe("/b");
  });

  it("keeps the shop account on store pages when both are signed in", () => {
    expect(accountLink({ signedIn: true, firstName: "Brian", business: biz }, "/cart")).toEqual({ href: "/account", name: "Brian", business: false });
    expect(accountLink({ signedIn: true, firstName: "Brian", business: biz }, "/b")?.href).toBe("/b");
  });

  it("says Sign in when nobody is signed in", () => {
    expect(accountLink({ signedIn: false, firstName: null, business: null }, "/b/sign-in")).toBeNull();
  });
});
