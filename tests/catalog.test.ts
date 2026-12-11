import { describe, expect, it } from "vitest";

import { activeCampaign, availability, currentPrice, interpretQuery, liveCampaign, searchProducts } from "@/lib/catalog";
import { mockProducts } from "@/lib/erp/mock-data";
import { parseProduct, parseProductList } from "@/lib/erp/parse";
import type { Product } from "@/lib/erp/types";

const products = parseProductList(mockProducts);
const byId = (id: string) => products.find((p) => p.id === id)!;

describe("availability lines (§14.4)", () => {
  it("renewed unit available → collect today", () => {
    expect(availability(byId("r-t480-7f2")).label).toBe("In stock at Deed · Collect today");
  });
  it("renewed unit sold → not orderable", () => {
    expect(availability(byId("r-t14g1-x8p")).orderable).toBe(false);
  });
  it("three or fewer → amber 'Only N left'", () => {
    const a = availability(byId("p-samsung-870-1tb"));
    expect(a.tone).toBe("warning");
    expect(a.short).toBe("Only 3 left");
  });
  it("supplier stock is never labelled in stock", () => {
    const base = structuredClone(mockProducts.find((p) => (p as Product).id === "p-epson-l3250")) as Record<string, unknown>;
    const p = parseProduct({ ...base, mode: "new_vendor", stock: [] });
    const a = availability(p);
    expect(a.label).toMatch(/^Ready in \d+(–\d+)? working days$/);
    expect(a.label).not.toMatch(/in stock|partner/i);
    expect(a.collectToday).toBe(false);
  });
  it("with no current vendor price or stock, it is ask-for-a-price (§4)", () => {
    const base = structuredClone(mockProducts.find((p) => (p as Product).id === "p-epson-l3250")) as Record<string, unknown>;
    const vendorOption = { ...(base.vendorOption as object), orderable: false };
    const p = parseProduct({ ...base, mode: "new_vendor", stock: [], vendorOption });
    expect(availability(p)).toMatchObject({ label: "Ask for a price", orderable: false, askForPrice: true });
  });
});

describe("campaign prices (§4)", () => {
  const p = byId("r-t480-7f2");
  const c = p.campaign!;
  it("applies only between start and end", () => {
    expect(currentPrice(p, Date.parse(c.startsAt) + 1000)).toBe(c.dealPrice);
    expect(currentPrice(p, Date.parse(c.endsAt) + 1000)).toBe(p.price);
    expect(activeCampaign(p, Date.parse(c.startsAt) - 1000)).toBeUndefined();
  });
  it("summarises the live campaign", () => {
    const s = liveCampaign(products, Date.parse(c.startsAt) + 1000)!;
    expect(s.name).toBe("Black November");
    expect(s.maxPct).toBe(15);
  });
});

describe("search (A1.6)", () => {
  it("reads a price ceiling and only returns real products under it", () => {
    const i = interpretQuery("thinkpad under 35k");
    expect(i.maxPrice).toBe(35000);
    const results = searchProducts(products, i);
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(r.brand).toBe("Lenovo");
      expect(currentPrice(r)).toBeLessThanOrEqual(35000);
    }
  });
  it("finds nothing rather than inventing a match", () => {
    expect(searchProducts(products, interpretQuery("macbook pro m3"))).toEqual([]);
  });
});
