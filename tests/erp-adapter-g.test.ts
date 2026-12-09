import { describe, expect, it } from "vitest";

import { listingsFor, type ErpCommerceItem } from "@/lib/erp/from-erp";
import { erpDeliveryAddress, fromErpHold, toErpHoldBody, toErpOrderBody } from "@/lib/erp/hold-adapter";
import { parseProduct } from "@/lib/erp/parse";

/** Replies in the shape deed-erp sends today (lib/commerce/catalog.server.ts, holds.server.ts). */
const ctx = { erpBase: "https://erp.example", departmentOf: () => "laptops" };
const campaign = { campaignId: "camp-1", campaignName: "December Deals", dealPrice: 40500, referencePrice: 45000, startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2099-12-31T00:00:00.000Z" };
const unit = {
  unitId: "u-1", serial: "••7F2", location: "shop", price: 42000, grade: "A" as const, batteryHealth: 91, storageHealth: 98,
  checks: [{ label: "Keyboard", result: "pass" as const }], cosmeticNotes: [], testedAt: "2026-12-01T08:00:00.000Z", specs: "Core i5, 16 GB, 512 GB",
  testStatus: "tested" as const, technician: "Amina", batteryCycles: 212, dealPrice: 37500,
  care: [{ id: "essential", name: "Essential", price: 3000, extraMonths: 12, totalMonths: 18, perks: ["Priority repair"] }],
};
const item: ErpCommerceItem = {
  id: "11111111-1111-4111-8111-111111111111", sku: "HP-840", name: "HP EliteBook 840", description: "", category: "Refurbished Laptops",
  productType: "refurbished", specs: { brand: "HP" }, price: 45000, currency: "KES", dealPrice: 40500, campaign, warrantyMonths: 6,
  serialTracked: true, stock: { shop: 2, total: 2 }, inStock: true, images: [], updatedAt: "2026-12-06T10:00:00.000Z",
  units: [unit, { ...unit, unitId: "u-2", testStatus: "on_bench" }],
} as unknown as ErpCommerceItem;

describe("ERP catalogue → store listings (deals, passport, Deed Care+, suppliers)", () => {
  const listings = listingsFor(item, ctx).map((l) => parseProduct(l));

  it("lists only units whose bench test is done", () => {
    expect(listings.map((p) => p.unit?.unitId)).toEqual(["u-1"]);
  });

  it("shows the unit's own deal price against its own price", () => {
    expect(listings[0]!.campaign).toMatchObject({ campaignId: "camp-1", campaignName: "December Deals", dealPrice: 37500, referencePrice: 42000 });
  });

  it("names the technician and reads battery cycles", () => {
    expect(listings[0]!.unit!.passport).toMatchObject({ technician: "Amina", batteryCycles: 212 });
  });

  it("offers Deed Care+ as the care group, with the ERP plan id", () => {
    const care = listings[0]!.unit!.upgrades.find((g) => g.kind === "care")!;
    expect(care.options.map((o) => [o.id, o.priceDelta, o.months, o.included])).toEqual([
      ["care:none", 0, 6, true],
      ["care:essential", 3000, 18, false],
    ]);
  });

  it("lists a supplier-sourced product as order-from-supplier, with no stock", () => {
    const vendorItem = { ...item, productType: "new", serialTracked: false, units: undefined, campaign: null, dealPrice: null, stock: { total: 0 }, inStock: false, sourcing: "vendor", vendorOption: { price: 43100, leadTimeDaysMin: 2, leadTimeDaysMax: 4, warranty: { months: 12, provider: "manufacturer" }, orderable: true, mode: "new_vendor" } } as unknown as ErpCommerceItem;
    const [p] = listingsFor(vendorItem, ctx).map((l) => parseProduct(l));
    expect(p).toMatchObject({ mode: "new_vendor", price: 43100, stock: [], vendorOption: { price: 43100, leadTimeDaysMin: 2, leadTimeDaysMax: 4 }, warranty: { months: 12, provider: "manufacturer" } });
  });
});

describe("store ↔ ERP hold and order bodies", () => {
  it("sends Deed Care+ as careId and passes the promo code", () => {
    const body = toErpHoldBody({ customerPhone: "+254712345678", customerRef: "c1", method: "mpesa", promoCode: "WELCOME10", lines: [
      { productId: "P~u-1", unitId: "u-1", quantity: 1, upgradeOptionIds: ["care:essential"] },
      { productId: "P~u-2", unitId: "u-2", quantity: 1, upgradeOptionIds: ["care:none"] },
    ] });
    expect(body).toEqual({ customerPhone: "+254712345678", customerRef: "c1", method: "mpesa", promoCode: "WELCOME10", lines: [
      { productId: "P~u-1", unitId: "u-1", quantity: 1, careId: "essential" },
      { productId: "P~u-2", unitId: "u-2", quantity: 1 },
    ] });
  });

  it("folds the ERP's Care+ line into its laptop and reads listPrice as the was price", () => {
    const hold = fromErpHold({ holdId: "h1", expiresAt: "2026-12-09T10:00:00.000Z", total: 40500, promoCode: "WELCOME10", discount: 500, lines: [
      { productId: "P~u-1", unitId: "u-1", quantity: 1, unitPrice: 37500, listPrice: 42000, campaignId: "camp-1" },
      { productId: "P~u-1#care", quantity: 1, unitPrice: 3000, care: { planId: "essential", extraMonths: 12 } },
    ] });
    expect(hold.lines).toEqual([{ productId: "P~u-1", unitId: "u-1", quantity: 1, unitPrice: 40500, referencePrice: 45000, campaignId: "camp-1" }]);
    expect(hold.total).toBe(hold.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0));
    expect(hold).toMatchObject({ promoCode: "WELCOME10", discount: 500 });
  });

  it("sends the delivery address as one line", () => {
    const address = { recipient: "Jane W", phone: "+254712345678", county: "Nairobi", town: "Westlands", street: "Rhapta Rd, Block B", landmark: "opposite the mall" };
    expect(erpDeliveryAddress(address)).toBe("Jane W, +254712345678, Rhapta Rd, Block B, landmark: opposite the mall, Westlands, Nairobi");
    const body = toErpOrderBody({ idempotencyKey: "k-12345678", holdId: "h1", storeOrderNumber: "DC-1", customer: { phone: "+254712345678", name: "Jane" }, fulfilment: { type: "delivery", address, fee: 300 }, lines: [], total: 1 });
    expect(body.fulfilment).toEqual({ type: "delivery", address: erpDeliveryAddress(address), fee: 300 });
  });
});
