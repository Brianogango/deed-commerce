import { describe, expect, it } from "vitest";

import { parseInStoreOrder } from "@/lib/erp/accounts";

describe("in-store purchases from the ERP (A3.2)", () => {
  it("reads a shop purchase with its lines", () => {
    expect(
      parseInStoreOrder({ id: "i1", number: "INV/2026/0042", date: "2026-11-02", status: "part_paid", total: 45000, paid: 20000, lines: [{ name: "HP EliteBook 840 G8", qty: 1, total: 45000, productId: "p1", serialEnd: "4XYZ" }, { name: "", qty: 1 }] }),
    ).toEqual({ id: "i1", number: "INV/2026/0042", date: "2026-11-02", status: "part_paid", total: 45000, lines: [{ name: "HP EliteBook 840 G8", qty: 1, serialEnd: "4XYZ" }] });
  });

  it("drops what it can't read and treats an unknown state as not paid", () => {
    expect(parseInStoreOrder({ id: "i1", number: "X", date: "2 Nov", total: 1 })).toBeNull();
    expect(parseInStoreOrder({ id: "i1", number: "X", date: "2026-11-02", total: "nope" })).toBeNull();
    expect(parseInStoreOrder(null)).toBeNull();
    expect(parseInStoreOrder({ id: "i1", number: "X", date: "2026-11-02", total: 10, status: "weird" })?.status).toBe("unpaid");
  });
});
