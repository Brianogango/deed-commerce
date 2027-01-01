import { expect, test } from "vitest";

import { en } from "@/lib/i18n/en";
import { sw } from "@/lib/i18n/sw";
import { termText } from "@/lib/term";

test("a warranty reads in years when it is whole years", () => {
  expect([1, 6, 12, 18, 24, 36].map((n) => termText(n))).toEqual(["1 month", "6 months", "1 year", "18 months", "2 years", "3 years"]);
  expect([1, 6, 12, 36].map((n) => termText(n, "sw"))).toEqual(["Mwezi 1", "Miezi 6", "Mwaka 1", "Miaka 3"]);
  expect(en.product.months(36, "Lenovo")).toBe("3 years · Lenovo");
  expect(sw.product.months(36, "Lenovo")).toBe("Miaka 3 · Lenovo");
  expect(en.cart.warranty(36)).toBe("3-year warranty");
  expect(en.cart.warranty(6)).toBe("6-month warranty");
});
