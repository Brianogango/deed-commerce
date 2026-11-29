import { describe, expect, it } from "vitest";

import { mockProducts } from "@/lib/erp/mock-data";
import { ErpDataError, parseProduct, parseProductList } from "@/lib/erp/parse";

const renewed = structuredClone(mockProducts[1]) as Record<string, unknown>;

describe("ERP whitelist parsing (§10)", () => {
  it("parses every sample product", () => {
    expect(parseProductList(mockProducts)).toHaveLength(mockProducts.length);
  });

  it("drops Internal and Restricted fields the store doesn't know about", () => {
    const leaky = {
      ...renewed,
      unitCost: 21000,
      margin: 0.18,
      supplierName: "Some Vendor Ltd",
      vendorTerms: "net 30",
      workshopNotes: "replaced keyboard",
      unit: { ...(renewed.unit as object), costPrice: 20000, fullSerial: "PF1ABC7F2" },
    };
    const p = parseProduct(leaky);
    const json = JSON.stringify(p);
    for (const word of ["unitCost", "margin", "supplierName", "Some Vendor", "vendorTerms", "workshopNotes", "costPrice", "fullSerial", "PF1ABC7F2", "21000", "20000"]) {
      expect(json).not.toContain(word);
    }
  });

  it("refuses an unmasked serial", () => {
    const bad = structuredClone(renewed) as { unit: { passport: { serialMasked: string } } };
    bad.unit.passport.serialMasked = "PF1ABC7F2";
    expect(() => parseProduct(bad)).toThrow(ErpDataError);
  });

  it("requires a unit on a renewed listing and forbids one elsewhere", () => {
    const noUnit = { ...renewed, unit: undefined };
    expect(() => parseProduct(noUnit)).toThrow(/needs its unit/);
    const stocked = structuredClone(mockProducts[7]) as Record<string, unknown>;
    expect(() => parseProduct({ ...stocked, unit: renewed.unit })).toThrow(/only Deed-tested/);
  });

  it("never accepts a zero or missing price", () => {
    expect(() => parseProduct({ ...renewed, price: 0 })).toThrow(ErpDataError);
    expect(() => parseProduct({ ...renewed, price: undefined })).toThrow(ErpDataError);
  });

  it("ignores a 'deal' that isn't below its reference price", () => {
    const campaign = { ...(renewed.campaign as object), dealPrice: 40000, referencePrice: 37500 };
    expect(parseProduct({ ...renewed, campaign }).campaign).toBeUndefined();
  });

  it("hides ratings with no reviews behind them", () => {
    expect(parseProduct({ ...renewed, rating: { average: 5, count: 0 } }).rating).toBeUndefined();
  });

  it("skips one bad product instead of failing the catalogue", () => {
    const list = parseProductList([renewed, { id: "broken" }]);
    expect(list).toHaveLength(1);
  });
});
