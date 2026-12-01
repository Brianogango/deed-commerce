import { describe, expect, it } from "vitest";

import { mockProducts } from "@/lib/erp/mock-data";
import { parseProduct } from "@/lib/erp/parse";

const renewed = parseProduct(structuredClone(mockProducts[0]));

describe("Deed Care+ and add-ons (A1.9)", () => {
  it("reads Deed Care+ as a care group with months on each plan", () => {
    const care = renewed.unit!.upgrades.find((g) => g.kind === "care")!;
    expect(care).toBeDefined();
    expect(care.options.filter((o) => o.included)).toHaveLength(1);
    expect(care.options.find((o) => o.included)!.priceDelta).toBe(0);
    expect(care.options.every((o) => typeof o.months === "number" && o.months >= renewed.warranty.months)).toBe(true);
  });

  it("treats hardware upgrades as parts", () => {
    expect(renewed.unit!.upgrades.filter((g) => g.kind === "part").map((g) => g.id)).toEqual(["memory", "storage"]);
  });

  it("reads the suggested add-ons and defaults to none", () => {
    expect(renewed.addOnIds.length).toBeGreaterThan(0);
    const raw = structuredClone(mockProducts[0]) as Record<string, unknown>;
    delete raw.addOnIds;
    expect(parseProduct(raw).addOnIds).toEqual([]);
  });

  it("defaults an ERP group without a kind to a part", () => {
    const raw = structuredClone(mockProducts[0]) as { unit: { upgrades: Record<string, unknown>[] } };
    for (const g of raw.unit.upgrades) delete g.kind;
    expect(parseProduct(raw).unit!.upgrades.every((g) => g.kind === "part")).toBe(true);
  });
});
