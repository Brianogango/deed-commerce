import { expect, test } from "vitest";

import { en } from "@/lib/i18n/en";
import { sw } from "@/lib/i18n/sw";
import { listingsFor } from "@/lib/erp/from-erp";
import { termText } from "@/lib/term";

test("a warranty reads in years when it is whole years", () => {
  expect([1, 6, 12, 18, 24, 36].map((n) => termText(n))).toEqual(["1 month", "6 months", "1 year", "18 months", "2 years", "3 years"]);
  expect([1, 6, 12, 36].map((n) => termText(n, "sw"))).toEqual(["Mwezi 1", "Miezi 6", "Mwaka 1", "Miaka 3"]);
  expect(en.product.months(36, "Lenovo")).toBe("3 years · Lenovo");
  expect(sw.product.months(36, "Lenovo")).toBe("Miaka 3 · Lenovo");
  expect(en.cart.warranty(36)).toBe("3-year warranty");
  expect(en.cart.warranty(6)).toBe("6-month warranty");
});

test("a short warranty on Deed's stock is Deed's own; a year or more is the maker's", () => {
  const ctx = { departmentOf: () => "other", campaigns: [] } as never;
  const of = (warrantyMonths: number | null) =>
    (listingsFor({ id: "a1b2c3d4-0000-4000-8000-000000000001", name: "HP 65W Blue Pin Adapter", productType: "new", category: "Accessories", price: 1000, specs: {}, images: [], stock: { total: 3, warehouse: 3, shop: 0 }, warrantyMonths } as never, ctx) as { warranty: unknown }[])[0]!.warranty;
  expect(of(6)).toEqual({ months: 6, provider: "deed" });
  expect(of(1)).toEqual({ months: 1, provider: "deed" });
  expect(of(12)).toEqual({ months: 12, provider: "manufacturer" });
  expect(of(null)).toEqual({ months: 0, provider: "manufacturer" });
});
