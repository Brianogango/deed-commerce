import { describe, expect, it } from "vitest";

import { businessCatalogue, businessItem } from "@/lib/business/catalogue";
import { getProducts } from "@/lib/erp/client";
import { UNIT_SEP } from "@/lib/erp/from-erp";

/** Deed Business sells the store at store prices: no contract price lists. */
describe("business price list", () => {
  it("is everything that can be bought on the store, at the store's price", async () => {
    delete process.env.ERP_BASE_URL;
    const [items, products] = await Promise.all([businessCatalogue(), getProducts()]);
    expect(items.length).toBeGreaterThan(5);
    const monitor = items.find((i) => i.productId === "p-dell-p2422h");
    expect(monitor?.price).toBe(27_500);
    expect(monitor?.erpProductId).toBe("p-dell-p2422h");
    // Nothing sold out is offered.
    const soldOut = products.filter((p) => p.stock.length && p.stock.every((s) => s.quantity === 0));
    for (const p of soldOut) expect(items.some((i) => i.productId === p.id)).toBe(false);
  });

  it("orders a renewed unit against its ERP product", async () => {
    const p = (await getProducts())[0]!;
    const unit = businessItem({ ...p, id: `prod-123${UNIT_SEP}unit-9` });
    expect(unit).toMatchObject({ productId: `prod-123${UNIT_SEP}unit-9`, erpProductId: "prod-123" });
  });
});
