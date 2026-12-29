import { describe, expect, it } from "vitest";

import { assignOrderUnits, parseOrderUnits } from "@/lib/order-units";

describe("parseOrderUnits", () => {
  it("keeps well-formed units and drops the rest", () => {
    const units = parseOrderUnits([
      { product_id: "p1", unit_id: "u1", serial_masked: "••••7F2Q" },
      { product_id: "p1", unit_id: "u1", serial_masked: "••••7F2Q" }, // the same unit twice
      { product_id: "p1" }, // no unit
      { product_id: "p 1", unit_id: "u2" }, // not an id
      "nonsense",
      { product_id: "p2", unit_id: "u3", serial_masked: "<b>••••9A</b>" },
    ]);
    expect(units).toEqual([
      { productId: "p1", unitId: "u1", serialMasked: "••••7F2Q" },
      { productId: "p2", unitId: "u3", serialMasked: "b••••9A/b" },
    ]);
  });

  it("is empty for anything that is not a list", () => {
    expect(parseOrderUnits(undefined)).toEqual([]);
    expect(parseOrderUnits({ product_id: "p1", unit_id: "u1" })).toEqual([]);
  });
});

describe("assignOrderUnits", () => {
  const unit = (productId: string, unitId: string, serialMasked?: string) => ({ productId, unitId, ...(serialMasked ? { serialMasked } : {}) });

  it("gives a line bought by quantity the unit delivered for its product", () => {
    const out = assignOrderUnits([{ id: "a", erpProductId: "p1", erpUnitId: null, quantity: 1 }], [unit("p1", "u1", "••••7F2Q")]);
    expect(out).toEqual([{ id: "a", erpUnitId: "u1", serialMasked: "••••7F2Q" }]);
  });

  it("leaves a line that already has its unit, and does not hand that unit to another line", () => {
    const out = assignOrderUnits(
      [
        { id: "a", erpProductId: "p1", erpUnitId: "u1", quantity: 1 },
        { id: "b", erpProductId: "p1", erpUnitId: null, quantity: 1 },
      ],
      [unit("p1", "u1", "••••0001"), unit("p1", "u2", "••••0002")],
    );
    expect(out).toEqual([{ id: "b", erpUnitId: "u2", serialMasked: "••••0002" }]);
  });

  it("takes up to the line's quantity and lists the serials", () => {
    const out = assignOrderUnits([{ id: "a", erpProductId: "p1", erpUnitId: null, quantity: 2 }], [unit("p1", "u1", "••••0001"), unit("p1", "u2", "••••0002"), unit("p1", "u3", "••••0003")]);
    expect(out).toEqual([{ id: "a", erpUnitId: "u1", serialMasked: "••••0001, ••••0002" }]);
  });

  it("does nothing for a product with no delivered unit", () => {
    expect(assignOrderUnits([{ id: "a", erpProductId: "p9", erpUnitId: null, quantity: 1 }], [unit("p1", "u1")])).toEqual([]);
  });
});
