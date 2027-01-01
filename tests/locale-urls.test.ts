import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { GET } from "@/app/api/lang/route";
import { storeHref } from "@/lib/i18n/config";
import { proxy } from "@/proxy";

it("keeps English and Kiswahili addresses stable despite a saved preference", () => {
  for (const cookie of ["deed_lang=sw", "deed_lang=en", ""]) {
    const rewrite = (path: string) => proxy(new NextRequest("https://shop.test" + path, { headers: { cookie } })).headers.get("x-middleware-rewrite");
    expect(rewrite("/services/it-support")).toBe("https://shop.test/en/services/it-support");
    expect(rewrite("/c/laptops?max=30000")).toBe("https://shop.test/en/cq/laptops?max=30000");
    expect(rewrite("/sw/c/laptops?max=30000")).toBe("https://shop.test/sw/cq/laptops?max=30000");
    expect(rewrite("/sw/services")).toBeNull();
  }
});

it("keeps a Kiswahili shopper in Kiswahili through buying, paying and signing in", () => {
  const at = (path: string, cookie: string) => proxy(new NextRequest("https://shop.test" + path, { headers: { cookie } })).headers.get("x-middleware-rewrite");
  for (const path of ["/cart", "/checkout", "/checkout/status/DC-1", "/orders/DC-1", "/account", "/sign-in/code"]) {
    expect(at(path, "deed_lang=sw")).toBe("https://shop.test/sw" + path);
    expect(at(path, "deed_lang=en")).toBe("https://shop.test/en" + path);
  }
  expect(storeHref("sw", "/terms")).toBe("/sw/terms");
});

it("keeps language on translated links and leaves other destinations intact", () => {
  expect(storeHref("sw", "/")).toBe("/sw");
  expect(storeHref("sw", "/c/laptops?max=30000#grid")).toBe("/sw/c/laptops?max=30000#grid");
  expect(storeHref("sw", "/renewed/example-g1e")).toBe("/sw/renewed/example-g1e");
  for (const path of ["/sw/cart", "/services/it-support", "/api/lang?to=en", "//other.test/", "https://other.test", "#main"]) {
    expect(storeHref("sw", path)).toBe(path);
  }
});

it("keeps the public page and query when switching language behind a reverse proxy", () => {
  const req = new Request("http://localhost:3100/api/lang?to=en", { headers: {
    "x-forwarded-host": "shop.test", referer: "https://shop.test/sw/c/laptops?max=30000",
  } });
  expect(GET(req).headers.get("location")).toBe("https://shop.test/c/laptops?max=30000");
});
