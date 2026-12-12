import { describe, expect, it } from "vitest";

import { type ErpCommerceItem, listingsFor } from "@/lib/erp/from-erp";

const ctx = { erpBase: "https://test-erp.example", departmentOf: () => "laptops" };

/** A new, stocked ERP product with no brand field, as the test ERP sends most of them. */
const item = (name: string): ErpCommerceItem =>
  ({
    id: "55555555-5555-4555-8555-555555555555",
    sku: "X",
    name,
    description: "",
    category: "Laptops",
    productType: "new",
    specs: {},
    price: 1000,
    currency: "KES",
    dealPrice: null,
    warrantyMonths: 12,
    serialTracked: false,
    stock: { shop: 1, warehouse: 0, total: 1 },
    inStock: true,
    images: [],
    updatedAt: "2026-12-09T09:00:00.000Z",
  }) as unknown as ErpCommerceItem;

const brandOf = (name: string) => (listingsFor(item(name), ctx)[0] as { brand: string }).brand;

describe("a product with no brand in the ERP", () => {
  it("takes the brand from the name, even when the name starts with spaces", () => {
    expect(brandOf("    HP OmniBook 7 Flip 16 (B88B1UA)")).toBe("HP");
    expect(brandOf("Dell Latitude 7490")).toBe("Dell");
    expect(brandOf("AVITA/15.6\" FHD Celeron")).toBe("Avita");
    expect(brandOf("ThinkPad T480 14\"")).toBe("Lenovo");
    expect(brandOf("Western Digital 1TB external drive")).toBe("WD");
  });

  it("never shows an ordinary word as a brand", () => {
    expect(brandOf("AFRICAN print laptop sleeve 15.6\"")).toBe("Generic");
    expect(brandOf("EXTERNAL DVD writer")).toBe("Generic");
    expect(brandOf("FLOWER pattern mouse pad")).toBe("Generic");
    expect(brandOf("Generic USB-C cable")).toBe("Generic");
  });

  it("uses Generic when the name starts with a size or a number", () => {
    expect(brandOf('16.0" 144 Hz Slim screen')).toBe("Generic");
    expect(brandOf("2.5-inch SATA 128GB SSD")).toBe("Generic");
  });
});

describe("specifications from the ERP", () => {
  const specsOf = (specs: Record<string, unknown>) => {
    const l = listingsFor({ ...item("Dell Latitude 7490"), specs } as ErpCommerceItem, ctx)[0] as { specs: { label: string; value: string }[]; keySpecs: string[] };
    return l;
  };

  it("reads the device facts and leaves out the ERP's bookkeeping", () => {
    const l = specsOf({ unit: "pcs", taxRatePct: 0, productKind: "storable", pricingCategoryId: "refurb_laptops", deviceConfig: { processor: "Intel Core i5", processorGeneration: "6th Gen", totalRamGb: 16, storageType: "SSD", primaryStorageGb: 256 } });
    expect(l.specs).toEqual([
      { label: "Processor", value: "Intel Core i5, 6th Gen" },
      { label: "Memory", value: "16 GB" },
      { label: "Storage", value: "256 GB SSD" },
    ]);
    expect(l.keySpecs).toEqual(["Intel Core i5, 6th Gen", "16 GB", "256 GB SSD"]);
  });

  it("shows 1024 GB as 1 TB, and no key facts rather than bookkeeping", () => {
    expect(specsOf({ deviceConfig: { primaryStorageGb: 1024, storageType: "SSD" } }).specs).toEqual([{ label: "Storage", value: "1 TB SSD" }]);
    expect(specsOf({ unit: "pcs", taxRatePct: 0 }).keySpecs).toEqual([]);
  });
});

describe("filter values from the ERP's spec sheet", () => {
  const attrs = (i: ErpCommerceItem) => (listingsFor(i, ctx)[0] as { attributes: Record<string, string> }).attributes;

  it("uses the ERP's facets when it sends them", () => {
    const i = { ...item("HP EliteBook 840 G5"), specs: { processor: "Intel Core i5-8350U, 8th Gen", memory: "8 GB" }, facets: { processor: "Core i5", generation: "8th Gen", memory: "8 GB", storage: "256 GB SSD", screen: '14"', junk: "x", os: 5 } } as unknown as ErpCommerceItem;
    expect(attrs(i)).toMatchObject({ processor: "Core i5", generation: "8th Gen", memory: "8 GB", storage: "256 GB SSD", screen: '14"' });
    expect(attrs(i)).not.toHaveProperty("junk");
  });

  it("reads the specs as before when the ERP sends no facets", () => {
    const i = { ...item("HP EliteBook 840 G5"), specs: { processor: "Intel Core i5-8350U, 8th Gen", memory: "8 GB" } } as unknown as ErpCommerceItem;
    expect(attrs(i)).toMatchObject({ processor: "Intel Core i5-8350U, 8th Gen", memory: "8 GB" });
  });
});

describe("items sold in colours", () => {
  const keySpecsOf = (over: Partial<ErpCommerceItem>) => (listingsFor({ ...item("Epson 103 Ink Bottle"), ...over } as ErpCommerceItem, ctx)[0] as { keySpecs: string[] }).keySpecs;

  it("leads with the colour, so two ink bottles don't look like one card twice", () => {
    expect(keySpecsOf({ specs: { Colour: "Cyan" } })[0]).toBe("Cyan");
    expect(keySpecsOf({ sku: "EPS-103-MAGENTA" })[0]).toBe("Magenta");
    expect(keySpecsOf({ description: "Genuine Epson ink, yellow, 65 ml" })[0]).toBe("Yellow");
  });

  it("doesn't repeat a colour the name already has", () => {
    expect(keySpecsOf({ name: "Epson 103 Black Ink Bottle", sku: "EPS-103-BLACK" })).not.toContain("Black");
  });
});
