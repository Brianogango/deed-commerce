import { describe, expect, it } from "vitest";

import { availability, modelKey } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { relatedTo, setupFor } from "@/lib/recommend";
import { displayImages } from "@/lib/standin";

describe("complete your setup", () => {
  it("suggests generic add-ons for a new laptop, all from Deed's own stock", async () => {
    const all = await getProducts();
    const laptop = all.find((p) => p.slug === "hp-250-g9-core-i5-12th-gen-8gb-512gb")!;
    const items = setupFor(laptop, all);
    expect(items.length).toBeGreaterThan(1);
    expect(items.map((i) => i.product.id)).toContain("p-logitech-m185");
    expect(items.length).toBeLessThanOrEqual(4);
    expect(items.map((i) => i.product.id)).not.toContain(laptop.id);
    for (const { product } of items) {
      expect(product.mode).toBe("new_stocked");
      expect(availability(product).orderable).toBe(true);
      expect(product.departmentSlug).not.toBe("laptops");
    }
    // Parts that must match the machine are never guessed.
    expect(items.some((i) => /charger|battery|ddr\d|sodimm/i.test(i.product.name) && i.slot !== "linked")).toBe(false);
  });

  it("puts the ERP's own links first", async () => {
    const all = await getProducts();
    const sleeve = all.find((p) => p.id === "p-sleeve-14")!;
    const laptop = { ...all.find((p) => p.departmentSlug === "laptops" && p.mode === "new_stocked")!, addOnIds: [sleeve.id], worksWith: [] } as Product;
    expect(setupFor(laptop, all)[0]).toMatchObject({ slot: "linked", product: { id: sleeve.id } });
  });

  it("never suggests ink by brand alone", async () => {
    const all = await getProducts();
    const printer = { ...all.find((p) => p.slug === "epson-ecotank-l3250")!, worksWith: [], addOnIds: [] } as Product;
    expect(setupFor(printer, all).some((i) => i.slot === "ink")).toBe(false);
  });
});

describe("other options", () => {
  it("shows things from the same department that can be bought, not the product itself", async () => {
    const all = await getProducts();
    const laptop = all.find((p) => p.slug === "hp-250-g9-core-i5-12th-gen-8gb-512gb")!;
    const related = relatedTo(laptop, all);
    expect(related.length).toBeGreaterThan(0);
    expect(related.map((p) => p.id)).not.toContain(laptop.id);
    for (const p of related) {
      expect(p.departmentSlug).toBe("laptops");
      expect(availability(p).orderable).toBe(true);
    }
  });

  it("shows each renewed model once, and none of the product's own model", async () => {
    const all = await getProducts();
    const unit = all.find((p) => p.mode === "deed_renewed")!;
    const twin = { ...unit, id: `${unit.id}-twin` } as Product;
    const other = all.find((p) => p.departmentSlug === unit.departmentSlug && p.mode === "deed_renewed" && modelKey(p) !== modelKey(unit))!;
    const otherTwin = { ...other, id: `${other.id}-twin` } as Product;
    const related = relatedTo(unit, [...all, twin, otherTwin]);
    const keys = related.map(modelKey);
    expect(keys).not.toContain(modelKey(unit));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("stand-in art", () => {
  it("draws accessories and UPS units as what they are", async () => {
    const all = await getProducts();
    // A sleeve has no drawing of its own: no picture rather than a RAM stick.
    expect(displayImages(all.find((p) => p.id === "p-sleeve-14")!)[0]).toBeUndefined();
    const ups = {
      ...all.find((p) => p.departmentSlug === "laptops")!,
      images: [],
      name: "EVI Power Uninterrupted Power Supply - 3000VA",
      categoryName: "Laptops",
    } as Product;
    expect(displayImages(ups)[0]!.url).toContain("/standin/ups-");
  });
});
