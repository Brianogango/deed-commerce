import { describe, expect, it } from "vitest";

import { activeCampaign, campaignIn, currentPrice, dealShowsIn } from "@/lib/catalog";
import { type ErpCampaign, type ErpCommerceItem, listingsFor } from "@/lib/erp/from-erp";
import { parseProduct } from "@/lib/erp/parse";

const ID = "ba29b6f2-8257-44f0-95f5-1d4f82709f93";
const CAMPAIGN_ID = "5c05b988-cbfd-41c0-b2d9-910178cf78e4";

const meta: ErpCampaign = {
  campaignId: CAMPAIGN_ID,
  name: "End Year Offer",
  startsAt: "2026-12-09T16:00:00.000Z",
  endsAt: "2026-12-16T16:00:00.000Z",
  live: true,
  placements: ["deals_row", "home_banner", "top_bar", "category_strip"],
  productIds: [ID],
};

const ctx = (campaigns: ErpCampaign[] = [meta]) => ({
  erpBase: "https://test-erp.example",
  departmentOf: () => "laptops",
  campaignOf: (id: string) => campaigns.find((c) => c.productIds.includes(id)),
});

const item = (o: Partial<ErpCommerceItem> = {}): ErpCommerceItem => ({
  id: ID,
  name: "Lenovo ThinkPad X270",
  category: "Laptops",
  productType: "new",
  price: 20500,
  dealPrice: 18500,
  serialTracked: false,
  stock: { shop: 2, warehouse: 0, total: 2 },
  images: [],
  updatedAt: "2026-12-09T09:00:00.000Z",
  ...o,
});

const listing = (i: ErpCommerceItem, c = ctx()) => parseProduct(listingsFor(i, c)[0], "listing");
const DURING = Date.parse("2026-12-10T08:00:00.000Z");
const BEFORE = Date.parse("2026-12-09T15:00:00.000Z");

describe("ERP campaigns", () => {
  it("shows the deal price while the campaign runs, with the normal price as the reference", () => {
    const p = listing(item());
    expect(p.campaign).toMatchObject({ campaignId: CAMPAIGN_ID, campaignName: "End Year Offer", dealPrice: 18500, referencePrice: 20500 });
    expect(currentPrice(p, DURING)).toBe(18500);
    expect(currentPrice(p, BEFORE)).toBe(20500);
  });

  it("takes the campaign's name and dates from the product's own record when it sends them", () => {
    const p = listing(item({ campaign: { id: "c2", name: "Flash", startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-02T00:00:00Z" } }), ctx([]));
    expect(p.campaign).toMatchObject({ campaignId: "c2", campaignName: "Flash" });
  });

  it("shows no deal without a lower deal price or without a campaign", () => {
    expect(listing(item({ dealPrice: null })).campaign).toBeUndefined();
    expect(listing(item({ dealPrice: 20500 })).campaign).toBeUndefined();
    expect(listing(item(), ctx([])).campaign).toBeUndefined();
  });

  it("shows a deal only in the spots the ERP chose", () => {
    const p = listing(item());
    const onlyDeals = [{ id: CAMPAIGN_ID, placements: ["deals_row"] }];
    expect(dealShowsIn(p, onlyDeals, "deals_row", DURING)).toBe(true);
    expect(dealShowsIn(p, onlyDeals, "home_banner", DURING)).toBe(false);
    expect(campaignIn([p], onlyDeals, "top_bar", DURING)).toBeUndefined();
    expect(campaignIn([p], [], "top_bar", DURING)?.name).toBe("End Year Offer");
    expect(activeCampaign(p, BEFORE)).toBeUndefined();
  });

  it("uses a renewed unit's own deal price, and offers its Deed Care+ plans", () => {
    const unit = {
      unitId: "u1",
      serial: "••11A",
      location: "warehouse",
      price: 19000,
      grade: "A" as const,
      batteryHealth: 91,
      storageHealth: 98,
      testedAt: "2026-12-08T10:00:00Z",
      technician: "Jane W.",
      dealPrice: 17500,
      care: [
        { id: "essential", name: "Deed Care+ Essential", price: 1140, extraMonths: 12, totalMonths: 18, perks: ["Priority repair"] },
        { id: "broken", name: "No price", price: 0, totalMonths: 18 },
      ],
    };
    const p = listing(item({ productType: "refurbished", serialTracked: true, warrantyMonths: 6, units: [unit] }));
    expect(p.campaign).toMatchObject({ dealPrice: 17500, referencePrice: 19000 });
    expect(p.unit?.passport.technician).toBe("Jane W.");
    const care = p.unit?.upgrades.find((g) => g.kind === "care");
    expect(care?.options.map((o) => [o.id, o.label, o.priceDelta, o.months, o.included])).toEqual([
      ["care-standard", "Standard warranty", 0, 6, true],
      ["essential", "Essential", 1140, 18, false],
    ]);
  });

  it("doesn't advertise a deal on a product that is out of stock", () => {
    const p = listing(item({ stock: { shop: 0, warehouse: 0, total: 0 } }));
    expect(campaignIn([p], [], "home_banner", DURING)).toBeUndefined();
    expect(activeCampaign(p, DURING)).toBeUndefined();
    expect(dealShowsIn(p, [], "category_strip", DURING)).toBe(false);
  });

  it("requires a matching category placement and ERP product target", () => {
    const p = listing(item());
    const printerDay = { ...p, campaign: { ...p.campaign!, campaignName: "Printer Day" } };
    expect(dealShowsIn(printerDay, [], "category_strip", DURING)).toBe(false);
    expect(dealShowsIn({ ...printerDay, departmentSlug: "printers" }, [], "category_strip", DURING)).toBe(true);
    const meta = { id: CAMPAIGN_ID, productIds: ["other"], placements: ["category_strip"] };
    expect(dealShowsIn(p, [meta], "category_strip", DURING)).toBe(false);
    expect(dealShowsIn(p, [{ ...meta, productIds: [p.id] }], "category_strip", DURING)).toBe(true);
  });
});
