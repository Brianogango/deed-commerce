import { expect, test } from "vitest";
import { displaySpec, tidyName } from "@/lib/erp/from-erp";
import { modelName, titleParts } from "@/lib/catalog";

test("conflicting laptop claims are suppressed only on affected models", () => {
  expect(displaySpec("MacBook Air M5", "13.6 inch Retina touchscreen")).toBe("13.6 inch Retina");
  expect(displaySpec("HP X360", "14 inch touchscreen")).toBe("14 inch touchscreen");
  expect(displaySpec("Lenovo ThinkPad X13 Gen 2", "Core i5, 12th Gen")).toBe("Core i5");
  expect(displaySpec("Lenovo ThinkPad X13 Gen 3", "Core i5, 12th Gen")).toBe("Core i5, 12th Gen");
  expect(displaySpec("ThinkPad X13 Gen 2", "11th Gen")).toBe("11th Gen");
});

test("preserve identifying variants and remove redundant processor copy", () => {
  expect(tidyName("Lenovo Thinkpad L490", "Lenovo")).toBe("Lenovo ThinkPad L490");
  expect(modelName("Dell Pro 14 Plus PB14250, Intel Core Ultra 7 255U, 16GB DDR5")).toBe("Dell Pro 14 Plus PB14250");
  expect(modelName("Epson 103 Ink Bottle - Cyan")).toBe("Epson 103 Ink Bottle - Cyan");
  expect(titleParts("ThinkPad L490 - 8th Gen - Intel Core i5 — 8th Gen Intel Core i5, 16GB RAM").build).toBe("8th Gen · Intel Core i5 · 16GB RAM");
});
