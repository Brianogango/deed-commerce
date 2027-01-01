import { describe, expect, it } from "vitest";

import { mockProducts } from "@/lib/erp/mock-data";
import { parseProductList } from "@/lib/erp/parse";
import type { Product } from "@/lib/erp/types";
import { landingInSearch, laptopsUpTo, modelRows, studentLaptops } from "@/lib/landing";

const all = parseProductList(mockProducts);
const base = all.find((p) => p.mode === "deed_renewed" && p.unit?.available)!;
const unit = (id: string, name: string, price: number, battery: number): Product =>
  ({ ...base, id, slug: id, name, price, campaign: undefined, unit: { ...base.unit!, unitId: id, available: true, passport: { ...base.unit!.passport, batteryHealthPct: battery } } }) as Product;

const nec = unit("n1", "NEC VersaPro 2-in-1 - 7th Gen (keyboard not included)", 11_500, 85);
const l1 = unit("l1", "Lenovo ThinkPad L490 - 8th Gen - Intel Core i5", 21_000, 82);
const l2 = unit("l2", "Lenovo ThinkPad L490 - 8th Gen - Intel Core i5", 21_000, 93);
const hp = unit("h1", "HP ProBook 640 G5 - Intel Core i5 8th Gen", 21_500, 66);
const list = [hp, l2, nec, l1];

describe("landing pages", () => {
  it("lists what costs the budget or less, cheapest first", () => {
    expect(laptopsUpTo(list, 20_000).map((p) => p.id)).toEqual(["n1"]);
    expect(laptopsUpTo(list, 30_000)[0]!.id).toBe("n1");
    expect(laptopsUpTo(list, 21_000)).toHaveLength(3);
  });
  it("offers students a strong battery and a keyboard", () => {
    expect(studentLaptops(list).map((p) => p.id).sort()).toEqual(["l1", "l2"]);
  });
  it("keeps a nearly empty page out of search, and the others in", () => {
    expect(landingInSearch("/laptops-under-20000", list)).toBe(false);
    expect(landingInSearch("/laptops-under-30000", list)).toBe(true);
    expect(landingInSearch("/student-laptops", [])).toBe(false);
    expect(landingInSearch("/computer-shop-nairobi", [])).toBe(true);
  });
  it("gives one row a model, with its units, battery range and price", () => {
    const row = modelRows(list).find((r) => r.name === "Lenovo ThinkPad L490")!;
    expect(row).toMatchObject({ units: 2, battery: "82–93%", from: 21_000, to: 21_000, noKeyboard: false });
    expect(modelRows(list)[0]).toMatchObject({ name: "NEC VersaPro 2-in-1", noKeyboard: true });
  });
});
