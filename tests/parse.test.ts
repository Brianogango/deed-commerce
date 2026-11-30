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

describe("Shop menu for the two-row header (plan v2.2, H1–H4)", () => {
  it("reads the ERP's menu: id/label/items, short names, the bar and groups", async () => {
    const { parseMenu } = await import("@/lib/erp/parse");
    const menu = parseMenu({
      departments: [
        {
          id: "printers", label: "Printers & scanners", icon: "print", kind: "products", blurb: null, navLabel: "Printers", inBar: true, items: 7,
          groups: [
            { label: "Printers", items: 5, categories: [{ name: "Laser printers", items: 3 }, { name: "Inkjet printers", items: 2 }] },
            { label: "Scanners", items: 2, categories: [] },
          ],
          categories: [{ name: "Laser printers", items: 3 }],
        },
        { id: "it-services", label: "IT services", icon: "headset", kind: "services", inBar: false, items: 1, categories: [] },
      ],
    });
    const [printers, services] = menu.departments;
    expect(printers).toMatchObject({ slug: "printers", name: "Printers & scanners", navLabel: "Printers", inBar: true, count: 7 });
    expect(printers?.groups.map((g) => g.name)).toEqual(["Printers", "Scanners"]);
    expect(printers?.groups[0]?.categories[1]).toEqual({ slug: "inkjet-printers", name: "Inkjet printers", count: 2 });
    expect(services).toMatchObject({ navLabel: "IT services", inBar: false, groups: [] });
  });

  it("keeps older menus working: first six in the bar, categories under one heading", async () => {
    const { parseMenu } = await import("@/lib/erp/parse");
    const departments = Array.from({ length: 8 }, (_, i) => ({ slug: `d${i}`, name: `Dept ${i}`, kind: "products", categories: [{ slug: "c", name: "Cat", count: 1 }] }));
    const menu = parseMenu({ departments });
    expect(menu.departments.map((d) => d.inBar)).toEqual([true, true, true, true, true, true, false, false]);
    expect(menu.departments[0]?.groups).toEqual([{ name: "Dept 0", count: 0, categories: [{ slug: "c", name: "Cat", count: 1 }] }]);
  });
});
