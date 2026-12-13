import { describe, expect, it } from "vitest";

import { activeCampaign, availability, currentPrice, liveCampaign } from "@/lib/catalog";
import { interpretQuery, searchProducts } from "@/lib/search";
import { mockProducts } from "@/lib/erp/mock-data";
import { parseProduct, parseProductList } from "@/lib/erp/parse";
import type { Product } from "@/lib/erp/types";

const products = parseProductList(mockProducts);
const byId = (id: string) => products.find((p) => p.id === id)!;

describe("availability lines (§14.4)", () => {
  it("renewed unit available → in stock (the day comes from the shop's hours, lib/hours.ts)", () => {
    expect(availability(byId("r-t480-7f2")).label).toBe("In stock at Deed");
  });
  it("renewed unit sold → not orderable", () => {
    expect(availability(byId("r-t14g1-x8p")).orderable).toBe(false);
  });
  it("three or fewer → 'Only N left' on the product page, never on the card", () => {
    const a = availability(byId("p-samsung-870-1tb"));
    expect(a.tone).toBe("warning");
    expect(a.label).toBe("In stock at Deed · Only 3 left");
    expect(a.short).toBe("In stock");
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
    // The biggest saving in KES, for small sales where "up to 3% off" would read weakly.
    expect(s.maxSave).toBeGreaterThan(0);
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

describe("renewed units share one card per model", () => {
  const base = byId("r-830g8-9qd");
  const unit = (unitId: string, price: number, grade: "A" | "B" | "C", battery: number, name = base.name): Product => ({
    ...base,
    id: `p830~${unitId}`,
    slug: `hp-830-${unitId}`,
    name,
    price,
    campaign: undefined,
    unit: { ...base.unit!, unitId, passport: { ...base.unit!.passport, grade, batteryHealthPct: battery, serialMasked: `••${unitId}` } },
  });
  const other = byId("p-samsung-870-1tb");
  const list = [unit("a1", 31000, "B", 69), other, unit("b2", 29000, "B", 70), unit("c3", 29000, "A", 60), unit("d4", 29000, "A", 66, `${base.name} — 32 GB`)];

  it("keeps the best-value unit of each model (any configuration), says how many units and options there are, and keeps the order", async () => {
    const { oneCardPerModel } = await import("@/lib/catalog");
    const cards = oneCardPerModel(list, 0);
    expect(cards.map((p) => p.id)).toEqual(["p830~d4", other.id]);
    expect(cards[0]!.unitsOfModel).toBe(4);
    expect(cards[0]!.configsOfModel).toBe(2);
    expect(cards[1]!.unitsOfModel).toBeUndefined();
  });

  it("groups one model however the ERP spelled its configuration", async () => {
    const { modelKey } = await import("@/lib/catalog");
    expect(modelKey(unit("e5", 1, "A", 90, "Hp EliteBook 830 G8 Non"))).toBe(modelKey(base));
    expect(modelKey(unit("e6", 1, "A", 90, "HP EliteBook 840 G8"))).not.toBe(modelKey(base));
  });

  it("gives each configuration its own canonical page: the 32 GB unit doesn't point to the 16 GB one", async () => {
    const { modelPage } = await import("@/lib/catalog");
    expect(modelPage(list[4]!, list, 0).id).toBe("p830~d4");
    expect(modelPage(list[0]!, list, 0).id).toBe("p830~c3");
  });

  it("lists the other units of the same model for the product page", async () => {
    const { siblingUnits } = await import("@/lib/catalog");
    expect(siblingUnits(list[0]!, list, 0).map((p) => p.id)).toEqual(["p830~d4", "p830~c3", "p830~b2"]);
    expect(siblingUnits(other, list, 0)).toEqual([]);
  });
});
