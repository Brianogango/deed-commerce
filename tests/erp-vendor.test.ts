import { basketTiming, bestExpress } from "@/lib/express";
import { feedItems } from "@/lib/feeds";
import { productLd } from "@/lib/structured-data";
import { describe, expect, it } from "vitest";

import { availability, readyInDays } from "@/lib/catalog";
import { type ErpCommerceItem, type ErpVendorOffer, listingsFor } from "@/lib/erp/from-erp";
import { parseProduct } from "@/lib/erp/parse";

const ctx = { erpBase: "https://test-erp.example", departmentOf: () => "laptops" };
const ID = "66666666-6666-4666-8666-666666666666";

const offer = (o: Partial<ErpVendorOffer> = {}): ErpVendorOffer => ({
  price: 46800,
  leadTimeDaysMin: 3,
  leadTimeDaysMax: 5,
  warrantyMonths: 12,
  warrantyProvider: "manufacturer",
  orderable: true,
  ...o,
});

const item = (o: Partial<ErpCommerceItem>): ErpCommerceItem => ({
  id: ID,
  sku: "X",
  name: "HP LaserJet Pro M404dw",
  description: "",
  category: "Printers",
  productType: "new",
  specs: {},
  price: 45000,
  dealPrice: null,
  warrantyMonths: 12,
  serialTracked: false,
  stock: { shop: 0, warehouse: 0, total: 0 },
  images: [],
  updatedAt: "2026-12-09T09:00:00.000Z",
  ...o,
});

/** The listings, each through the same checks as every ERP reply. */
const listings = (i: ErpCommerceItem) => listingsFor(i, ctx).map((l, n) => parseProduct(l, `listing[${n}]`));

describe("vendor offers from the ERP", () => {
  it("a new product Deed doesn't stock is sold from the vendor, at the offer's price", () => {
    const [p, ...rest] = listings(item({ vendorOffer: offer() }));
    expect(rest).toHaveLength(0);
    expect(p).toMatchObject({ id: ID, mode: "new_vendor", price: 46800, stock: [] });
    expect(p!.vendorOption).toEqual({ price: 46800, leadTimeDaysMin: 3, leadTimeDaysMax: 5, orderable: true, maxQty: null, warranty: { months: 12, provider: "manufacturer", providerName: "HP" } });
    expect(availability(p!).orderable).toBe(true);
    expect(availability(p!).collectToday).toBe(false);
  });

  it("a new product Deed has in stock stays Deed's, with the vendor as the second choice", () => {
    const [p] = listings(item({ stock: { shop: 1, warehouse: 0, total: 1 }, vendorOffer: offer() }));
    expect(p).toMatchObject({ mode: "new_stocked", price: 45000 });
    expect(p!.vendorOption?.price).toBe(46800);
    expect(availability(p!).collectToday).toBe(true);
  });

  it("a held offer is shown but can't be ordered", () => {
    const [p] = listings(item({ vendorOffer: offer({ orderable: false }) }));
    expect(p!.vendorOption?.orderable).toBe(false);
    expect(availability(p!).orderable).toBe(false);
  });

  it("a refurbished product with no tested Deed unit is vendor-refurbished, with the vendor's description and warranty", () => {
    const [p] = listings(
      item({
        name: "Dell OptiPlex 7070 SFF",
        category: "Desktops",
        productType: "refurbished",
        vendorOffer: offer({ price: 24000, warrantyMonths: 3, warrantyProvider: "vendor", conditionNotes: "Light cosmetic wear" }),
      }),
    );
    expect(p).toMatchObject({ mode: "vendor_refurbished", price: 24000, warranty: { months: 3, provider: "vendor", providerName: "Deed" } });
    expect(p!.specs).toContainEqual({ label: "Condition", value: "Light cosmetic wear" });
    expect(p!.unit).toBeUndefined();
  });

  it("Deed's tested units come first: no vendor listing while Deed has one", () => {
    const unit = { unitId: "u1", serial: "••7F2", location: "shop", price: 30000, grade: "A" as const, batteryHealth: 90, storageHealth: 97, testedAt: "2026-12-01T09:00:00.000Z", checks: [], cosmeticNotes: [] };
    const out = listings(item({ productType: "refurbished", serialTracked: true, stock: { shop: 1, total: 1 }, units: [unit], vendorOffer: offer() }));
    expect(out.map((p) => p.mode)).toEqual(["deed_renewed"]);
  });

  it("a partner order is never ready the same day: 0–1 days reads as 1 working day", () => {
    expect(listings(item({ vendorOffer: offer({ leadTimeDaysMin: 0, leadTimeDaysMax: 1 }) }))[0]!.vendorOption).toMatchObject({ leadTimeDaysMin: 1, leadTimeDaysMax: 1 });
    expect(listings(item({ vendorOffer: offer({ leadTimeDaysMin: 0, leadTimeDaysMax: 3 }) }))[0]!.vendorOption).toMatchObject({ leadTimeDaysMin: 1, leadTimeDaysMax: 3 });
  });

  it("an offer without a price or a sensible lead time is ignored, not guessed", () => {
    expect(listings(item({ vendorOffer: offer({ price: 0 }) }))[0]!.mode).toBe("new_stocked");
    expect(listings(item({ vendorOffer: offer({ leadTimeDaysMin: 5, leadTimeDaysMax: 2 }) }))[0]!.vendorOption).toBeUndefined();
    expect(listings(item({ productType: "refurbished", vendorOffer: null }))).toEqual([]);
  });

  it("reads the ERP's vendorOption as it sends it today, with how many can be ordered in", () => {
    const [p] = listings(item({ vendorOffer: undefined, vendorOption: { price: 52000, leadTimeDaysMin: 2, leadTimeDaysMax: 3, orderable: true, warranty: { months: 12, provider: "manufacturer" }, mode: "new_vendor", maxQty: 6 } }));
    expect(p).toMatchObject({ mode: "new_vendor", price: 52000, vendorOption: { orderable: true, maxQty: 6, leadTimeDaysMin: 2, leadTimeDaysMax: 3 } });
    expect(JSON.stringify(p)).not.toMatch(/partner/i);
  });
});

describe("local express availability", () => {
  const product = (changes: Partial<ErpVendorOffer> = {}) => listings(item({ vendorOffer: offer({ leadTimeDaysMin: 2, leadTimeDaysMax: 4, ...changes }) }))[0]!;
  it("offers a stock check when the ERP says so, without claiming on-site stock", () => {
    expect(availability(product()).label).toContain("2–4 working days");
    const p = product({ leadTimeMinutes: 30 });
    expect(availability(p)).toMatchObject({ orderable: true, collectToday: false });
    expect(availability(p).label).toContain("30 minutes");
    expect(availability(p, "sw").label).toContain("dakika 30");
    expect(availability(p).label).toContain("stock confirmation");
  });
  it("honours explicit minutes and standard-order overrides", () => {
    expect(availability(product({ leadTimeMinutes: 90 })).label).toContain("90 minutes");
    expect(availability(product({ leadTimeMinutes: 0 })).label).toContain("2–4 working days");
    expect(availability(product({ leadTimeDaysMax: 5 })).label).toContain("2–5 working days");
  });
  it("the home page promises the fastest item on offer, and nothing when there is none", () => {
    expect(bestExpress([product(), product({ leadTimeMinutes: 90 }), product({ leadTimeMinutes: 45 })])).toBe(45);
    expect(bestExpress([product(), product({ leadTimeMinutes: 30, orderable: false })])).toBeNull();
  });
  it("keeps the slowest item in a mixed cart", () => {
    const fast = readyInDays(product({ leadTimeMinutes: 30 }), 1);
    expect(basketTiming([null, fast])).toBe("express");
    expect(basketTiming([fast, readyInDays(product({ leadTimeDaysMin: 3, leadTimeDaysMax: 5 }), 1)])).toBe("3–5");
    expect(basketTiming([null])).toBeNull();
  });
  it("stays a backorder for search engines, express or not", () => {
    for (const confirmed of [false, true]) {
      const p = product(confirmed ? { leadTimeMinutes: 30 } : {});
      p.images = [{ url: "https://example.org/photo.jpg", alt: "Printer", width: 800, height: 800 }];
      expect(feedItems([p])[0]?.availability).toBe("backorder");
      expect(productLd(p)).toMatchObject({ offers: { availability: "https://schema.org/BackOrder" } });
    }
  });
  it("never offers express when held or quantity is zero", () => {
    for (const p of [product({ leadTimeMinutes: 30, orderable: false }), product({ leadTimeMinutes: 30, maxQty: 0 })]) {
      expect(availability(p).orderable).toBe(false);
      expect(availability(p).label).not.toContain("30 minutes");
    }
  });
});

describe("supplier dispatch confirmation", () => {
  const confirmed = { price: 3000, orderable: true, leadTimeDaysMin: 2, leadTimeDaysMax: 4, leadTimeMinutes: 30, maxQty: 2, readyToShip: true };
  const image = { url: "https://example.org/ink.jpg", alt: "Ink", width: 800, height: 800 };
  it("keeps Google, the product and the feed aligned for either ERP format", () => {
    for (const data of [{ vendorOption: confirmed }, { vendorOffer: offer(confirmed) }]) {
      const p = listings(item(data))[0]!;
      p.images = [image];
      expect(availability(p)).toMatchObject({ collectToday: false, supplierReady: true });
      expect(availability(p, "sw").short).toBe("Tayari kutumwa");
      expect(feedItems([p])[0]).toMatchObject({ availability: "in_stock", availabilityDate: undefined });
      expect(productLd(p)).toMatchObject({ offers: { availability: "https://schema.org/InStock" } });
    }
  });
  it("keeps unconfirmed stock on backorder and omits withdrawn offers", () => {
    for (const override of [{ readyToShip: false }, { maxQty: null }, { leadTimeMinutes: 0 }, { maxQty: 0 }, { orderable: false }]) {
      const p = listings(item({ vendorOption: { ...confirmed, ...override } }))[0]!;
      p.images = [image];
      expect(availability(p).supplierReady).toBeFalsy();
      const entry = feedItems([p])[0];
      if (override.maxQty === 0 || override.orderable === false) expect(entry).toBeUndefined();
      else expect(entry?.availability).toBe("backorder");
    }
  });
});
