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
    expect(brandOf("AVITA/15.6\" FHD Celeron")).toBe("AVITA");
  });

  it("uses Generic when the name starts with a size or a number", () => {
    expect(brandOf('16.0" 144 Hz Slim screen')).toBe("Generic");
    expect(brandOf("2.5-inch SATA 128GB SSD")).toBe("Generic");
  });
});
