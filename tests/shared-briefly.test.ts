import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { SHARED_SECONDS } from "@/lib/shared-briefly";
import { proxy } from "@/proxy";

// X-Accel-Expires tells our Nginx page cache (scripts/nginx-page-cache.sh) that one answer may be handed
// to everyone for a few seconds. It must only ever sit on answers that are the same for every visitor.

vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn(async () => ({ customer: { firstName: "Amina" } })) }));
vi.mock("@/lib/business/session", () => ({ getBizSession: vi.fn(async () => null), secondFactorDone: () => false }));
vi.mock("@/lib/cart", () => ({ cartCount: vi.fn(async () => 3) }));

const visit = (path: string, cookie?: string) =>
  proxy(new NextRequest(`https://shop.test${path}`, { headers: { host: "shop.test", ...(cookie ? { cookie } : {}) } }));

describe("what the shop lets Nginx hand to everyone", () => {
  it("a department with filters, in either language", () => {
    expect(visit("/c/laptops?brand=hp").headers.get("x-accel-expires")).toBe(SHARED_SECONDS);
    expect(visit("/sw/c/laptops?brand=hp").headers.get("x-accel-expires")).toBe(SHARED_SECONDS);
    expect(visit("/c/laptops?brand=hp", "deed_lang=sw").headers.get("x-accel-expires")).toBe(SHARED_SECONDS);
  });

  it("no per-visitor page: cart, checkout, account, search, sign-in", () => {
    for (const path of ["/cart", "/checkout", "/account", "/account/orders", "/search?q=laptop", "/sign-in", "/compare?ids=1,2"]) {
      expect(visit(path).headers.get("x-accel-expires"), path).toBeNull();
    }
  });

  it("pages the shop caches itself need no note (their own Cache-Control says it)", () => {
    for (const path of ["/", "/c/laptops", "/c/laptops?utm_source=x", "/p/some-laptop", "/deals"]) {
      expect(visit(path).headers.get("x-accel-expires"), path).toBeNull();
    }
  });
});

describe("/api/session", () => {
  it("with no cookie at all: the fixed nobody-signed-in answer, marked for Nginx, never for browsers", async () => {
    const { GET } = await import("@/app/api/session/route");
    const res = await GET(new Request("https://shop.test/api/session"));
    expect(await res.json()).toEqual({ signedIn: false, firstName: null, cartCount: 0, business: null });
    expect(res.headers.get("x-accel-expires")).toBe(SHARED_SECONDS);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("with any cookie: looked up for that visitor and never marked", async () => {
    const { GET } = await import("@/app/api/session/route");
    const res = await GET(new Request("https://shop.test/api/session", { headers: { cookie: "anything=1" } }));
    expect(await res.json()).toEqual({ signedIn: true, firstName: "Amina", cartCount: 3, business: null });
    expect(res.headers.get("x-accel-expires")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});
