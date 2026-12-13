import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import { availability, currentPrice } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { feedGap, feedItems, merchantFeedXml } from "@/lib/feeds";
import { GUIDES } from "@/lib/guides/content";
import { indexNowKey, submitUrls } from "@/lib/indexnow";

async function catalogue() {
  delete process.env.ERP_BASE_URL;
  return getProducts();
}

describe("Merchant Center feed (Phase 4)", () => {
  it("lists what can be bought, at today's price, and nothing that can't", async () => {
    const products = await catalogue();
    const items = feedItems(products);
    const ids = new Set(items.map((i) => i.id));
    for (const p of products) {
      const held = (p.mode === "new_vendor" || p.mode === "vendor_refurbished") && !p.vendorOption?.orderable;
      const sold = p.mode === "deed_renewed" && !availability(p).orderable;
      if (held || sold) expect(ids.has(p.id)).toBe(false);
    }
    for (const i of items) {
      const p = products.find((x) => x.id === i.id)!;
      expect(i.salePrice ?? i.price).toBe(currentPrice(p));
      expect(i.condition).toBe(p.mode === "deed_renewed" || p.mode === "vendor_refurbished" ? "refurbished" : "new");
    }
    const deal = items.find((i) => i.salePrice !== undefined);
    if (deal) {
      expect(deal.price).toBeGreaterThan(deal.salePrice!);
      expect(deal.saleDates).toMatch(/^\d{4}-.+\/\d{4}-/);
    }
  });
  it("escapes text and carries no cost or supplier fields", () => {
    const p = { id: "x&1", slug: "x", mode: "new_stocked", name: 'Cable <USB> & "C"', brand: "A&B", brandSlug: "ab", departmentSlug: "parts-accessories", categorySlug: "c", categoryName: "Cables", description: "", keySpecs: [], attributes: {}, specs: [], inTheBox: [], price: 500, stock: [{ locationId: "l", locationName: "Shop", quantity: 3 }], warranty: { months: 0, provider: "manufacturer" }, worksWith: [], updatedAt: "2026-11-30T00:00:00Z", images: [{ url: "/photos/cable.jpg" }] } as unknown as Product;
    const xml = merchantFeedXml([p]);
    expect(xml).toContain("Cable &lt;USB&gt; &amp; &quot;C&quot;");
    expect(xml).toContain("<g:price>500.00 KES</g:price>");
    expect(xml).not.toMatch(/cost|supplier|vendor_price|margin/i);
  });
});

describe("Merchant Center feed gaps", () => {
  const base = { id: "g1", slug: "g", mode: "new_stocked", name: "Mouse", brand: "Logi", brandSlug: "logi", departmentSlug: "parts-accessories", categorySlug: "c", categoryName: "Mice", description: "", keySpecs: [], attributes: {}, specs: [], inTheBox: [], price: 900, stock: [{ locationId: "l", locationName: "Shop", quantity: 3 }], warranty: { months: 0, provider: "manufacturer" }, worksWith: [], updatedAt: "2026-11-30T00:00:00Z" };
  it("leaves out products with no photo or no price, which Google would disapprove", () => {
    const noPhoto = { ...base, id: "a", images: [] } as unknown as Product;
    const noPrice = { ...base, id: "b", price: 0, images: [{ url: "/p.jpg" }] } as unknown as Product;
    const ready = { ...base, id: "c", images: [{ url: "/p.jpg" }] } as unknown as Product;
    expect(feedGap(noPhoto)).toBe("no_photo");
    expect(feedGap(noPrice)).toBe("no_price");
    expect(feedGap(ready)).toBeNull();
    expect(feedItems([noPhoto, noPrice, ready]).map((i) => i.id)).toEqual(["c"]);
  });
});

describe("IndexNow (Phase 4)", () => {
  it("does nothing without a valid key or off the live site", async () => {
    delete process.env.INDEXNOW_KEY;
    expect(indexNowKey()).toBeNull();
    expect(await submitUrls(["https://deed.africa/p/x"])).toBe("skipped");
    process.env.INDEXNOW_KEY = "bad key!";
    expect(indexNowKey()).toBeNull();
    process.env.INDEXNOW_KEY = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";
    expect(indexNowKey()).toBe("a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6");
    // SITE_ENV isn't production in tests, so nothing is sent.
    expect(await submitUrls(["https://deed.africa/p/x"])).toBe("skipped");
    delete process.env.INDEXNOW_KEY;
  });
});

describe("answer pages (Phase 4, §17)", () => {
  it("each guide answers first, has questions, and quotes only live prices", async () => {
    const products = await catalogue();
    const ctx = { products, now: Date.now() };
    const livePrices = new Set(products.map((p) => `KES ${currentPrice(p, ctx.now).toLocaleString("en-KE")}`));
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const g of GUIDES) {
      const html = renderToStaticMarkup(<>{g.answer(ctx)}{g.body(ctx)}</>);
      expect(html.length).toBeGreaterThan(120);
      expect(g.faqs(ctx).length).toBeGreaterThanOrEqual(3);
      // Every "KES n" in a guide's answer is a price in today's catalogue, except the guide's own budget bands.
      const text = renderToStaticMarkup(<>{g.answer(ctx)}</>);
      for (const m of text.match(/KES \d{1,3}(?:,\d{3})*/g) ?? []) expect(livePrices.has(m), `${g.slug}: ${m}`).toBe(true);
    }
  });
});
