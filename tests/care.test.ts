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

describe("Deed Care+ at checkout (ERP holds take careId)", () => {
  it("sends the plan as careId and gets it back as its own line for that unit", async () => {
    delete process.env.ERP_BASE_URL; // mock ERP, which prices care the way the ERP does
    const { createHold } = await import("@/lib/erp/commerce");
    const r = await createHold({
      customerPhone: "+254744000001",
      customerRef: "care-1",
      method: "mpesa",
      lines: [{ productId: "r-830g8-9qd", unitId: "unit-r-830g8-9qd", quantity: 1, upgradeOptionIds: ["care-essential"], careId: "care-essential" }],
    });
    if (!("hold" in r)) throw new Error("hold refused");
    const [unit, care] = r.hold.lines as [(typeof r.hold.lines)[number], (typeof r.hold.lines)[number]?];
    expect(unit.productId).toBe("r-830g8-9qd");
    expect(care!.productId).toBe("r-830g8-9qd#care");
    expect(care!.care).toEqual({ planId: "care-essential", extraMonths: 12 });
    expect(r.hold.total).toBe(unit.unitPrice + care!.unitPrice);
  });

  it("refuses a plan the unit doesn't offer", async () => {
    const { createHold } = await import("@/lib/erp/commerce");
    const r = await createHold({ customerPhone: "+254744000002", customerRef: "care-2", method: "mpesa", lines: [{ productId: "r-7490-2lm", unitId: "unit-r-7490-2lm", quantity: 1, upgradeOptionIds: [], careId: "gold" }] });
    expect("refusal" in r && r.refusal.reason).toBe("unavailable");
  });
});

describe("Deed Care+ from the ERP's unit list", () => {
  it("lists the standard warranty first, then each plan with its perks and total months", async () => {
    const { listingsFor } = await import("@/lib/erp/from-erp");
    const item = {
      id: "11111111-1111-4111-8111-111111111111", name: "Dell XPS 15 9510", category: "Laptops", productType: "refurbished", price: 79500, warrantyMonths: 6,
      serialTracked: true, stock: { total: 1 }, updatedAt: "2026-12-01T00:00:00Z",
      units: [{
        unitId: "22222222-2222-4222-8222-222222222222", serial: "•••4X2", location: "shop", price: 79500, grade: "B", batteryHealth: 88, storageHealth: 97, testedAt: "2026-12-01T00:00:00Z", testStatus: "passed",
        care: [
          { id: "essential", name: "Deed Care+ Essential", price: 4770, extraMonths: 12, totalMonths: 18, perks: ["Priority repair at our Nairobi service centre"] },
          { id: "plus", name: "Deed Care+ Plus", price: 7950, extraMonths: 24, totalMonths: 30, perks: ["One free service and cleaning a year", "Loan laptop during repairs, when available"] },
          { id: "starter-bundle", name: "Deed Care+ Starter Bundle", price: 7160, extraMonths: 12, totalMonths: 18, perks: ["Laptop bag", "Wireless mouse"] },
        ],
      }],
    } as Parameters<typeof listingsFor>[0];
    const p = parseProduct(listingsFor(item, { erpBase: "https://erp.test", departmentOf: () => "laptops" })[0]);
    const care = p.unit!.upgrades.find((g) => g.kind === "care")!;
    expect(care.options.map((o) => [o.id, o.label, o.priceDelta, o.months])).toEqual([
      ["care-standard", "Standard warranty", 0, 6],
      ["essential", "Essential", 4770, 18],
      ["plus", "Plus", 7950, 30],
      ["starter-bundle", "Starter Bundle", 7160, 18],
    ]);
    expect(care.options[2]!.detail).toBe("One free service and cleaning a year · Loan laptop during repairs, when available");
  });
});
