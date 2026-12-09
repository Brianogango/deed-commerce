import { describe, expect, it } from "vitest";

import { productPosterCards } from "@/lib/campaign-posters";
import type { StoreCampaign } from "@/lib/erp/client";
import { listingsFor, type ErpCommerceItem } from "@/lib/erp/from-erp";
import { parseProduct } from "@/lib/erp/parse";

const ctx = { erpBase: "https://erp.example", departmentOf: () => "laptops" };
const HP = "11111111-1111-4111-8111-111111111111";
const DELL = "22222222-2222-4222-8222-222222222222";
const camp = { campaignId: "c-xmas", campaignName: "Christmas tech deals", dealPrice: 0, referencePrice: 0, startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2099-01-01T00:00:00.000Z" };
const unit = (unitId: string, price: number, dealPrice: number) => ({
  unitId, serial: "••7F2", location: "shop", price, dealPrice, grade: "A", batteryHealth: 91, storageHealth: 98, checks: [], cosmeticNotes: [],
  testedAt: "2026-12-01T08:00:00.000Z", specs: "Core i7, 32 GB, 512 GB", testStatus: "tested",
});
const hp = { id: HP, sku: "Z", name: "HP ZBook Fury 15 G7", description: "", category: "Refurbished Laptops", productType: "refurbished", specs: { brand: "HP" }, price: 82000, currency: "KES", dealPrice: 73000, campaign: { ...camp, dealPrice: 73000, referencePrice: 82000 }, warrantyMonths: 6, serialTracked: true, stock: { shop: 2, total: 2 }, inStock: true, images: [], updatedAt: "2026-12-06T10:00:00.000Z", units: [unit("u-dear", 84000, 75000), unit("u-cheap", 82000, 73000)] } as unknown as ErpCommerceItem;
const dell = { ...hp, id: DELL, name: "Dell Latitude E5270", units: [] } as unknown as ErpCommerceItem;
const products = [...listingsFor(hp, ctx), ...listingsFor(dell, ctx)].map((l) => parseProduct(l));
const poster = (productId: string) => ({ productId, url: `https://erp.example/api/public/v1/commerce/campaigns/c-xmas/products/${productId}/poster?v=1`, width: 1080, height: 1350 });
const campaign: StoreCampaign = {
  campaignId: "c-xmas", name: "Christmas tech deals", startsAt: camp.startsAt, endsAt: camp.endsAt, live: true, placements: ["deals_row"], productIds: [HP, DELL],
  posters: { alt: "Christmas tech deals", link: null, wide: null, phone: null, products: [poster(HP), poster(DELL)] },
};

describe("product posters (made in the ERP like social posts)", () => {
  it("links each poster to that product's cheapest unit on the deal, and says the price for screen readers", () => {
    const cards = productPosterCards([campaign], products);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.href).toBe(`/renewed/${products.find((p) => p.unit?.unitId === "u-cheap")!.slug}`);
    expect(cards[0]!.alt).toMatch(/HP ZBook Fury 15 G7, KES\s?73,000 \(was KES\s?82,000\)\. Christmas tech deals\./);
  });

  it("leaves out sold-out products and campaigns that ended or haven't started", () => {
    expect(productPosterCards([campaign], products).map((c) => c.key)).not.toContain(`c-xmas:${DELL}`);
    expect(productPosterCards([{ ...campaign, live: false }], products)).toEqual([]);
    expect(productPosterCards([{ ...campaign, endsAt: "2020-01-01T00:00:00.000Z" }], products)).toEqual([]);
  });
});
