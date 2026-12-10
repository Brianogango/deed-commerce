import { describe, expect, it } from "vitest";

import { buildFacets, applyListingQuery, parseListingQuery } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";
import { memorySize, processorFamily, processorGeneration, productFacetValues, screenSize, storageSize } from "@/lib/facets";

describe("processor values", () => {
  it.each([
    ["AMD RYZEN 7", "Ryzen 7", undefined],
    ["Core i7-1255U", "Core i7", "12th Gen"],
    ["Core Ultra 7 256V", "Core Ultra 7", "Series 2"],
    ["Intel Celeron", "Celeron", undefined],
    ["Intel Celeron N4020", "Celeron", undefined],
    ["Intel Core i5, 5th Gen", "Core i5", "5th Gen"],
    ["Intel Core i5, 6th GEN", "Core i5", "6th Gen"],
    ["Intel Core i5, 11th Gen", "Core i5", "11th Gen"],
    ["Intel Core i5, 13th Gen", "Core i5", "13th Gen"],
    ["Intel Core i7", "Core i7", undefined],
    ["Intel Core 5 Gen 11", "Core 5", "11th Gen"],
    ["i5-8250U", "Core i5", "8th Gen"],
    ["Apple M2 Pro", "Apple M2 Pro", undefined],
  ])("%s → %s, %s", (text, family, gen) => {
    expect(processorFamily(text)).toBe(family);
    expect(processorGeneration(text)).toBe(gen);
  });

  it("puts the AMD model number into no generation", () => {
    expect(productFacetValues({ processor: "AMD Ryzen 5 5500U" })).toEqual({ processor: "Ryzen 5" });
  });
});

describe("sizes", () => {
  it("normalises memory, storage and screens", () => {
    expect(memorySize("8GB DDR4")).toBe("8 GB");
    expect(memorySize("16 gb")).toBe("16 GB");
    expect(storageSize("512GB NVMe")).toBe("512 GB SSD");
    expect(storageSize("1TB SSD")).toBe("1 TB SSD");
    expect(storageSize("1000 GB HDD")).toBe("1 TB HDD");
    expect(storageSize("256 GB")).toBe("256 GB");
    expect(screenSize('14.0"')).toBe('14"');
    expect(screenSize("15.6 inch FHD")).toBe('15.6"');
  });
});

const product = (id: string, attributes: Record<string, string>) =>
  ({ id, attributes, categorySlug: "x", brand: "HP", mode: "new", stock: [], price: 1000, campaigns: [] }) as unknown as Product;

describe("listing facets", () => {
  const products = [
    product("a", { processor: "Intel Core i5, 6th Gen", memory: "8GB", storage: "1 TB SSD" }),
    product("b", { processor: "Intel Core i5, 6th GEN", memory: "16 GB", storage: "512GB SSD" }),
    product("c", { processor: "Core i7-1255U", memory: "8 GB", storage: "256 GB SSD" }),
  ];

  it("merges duplicates and orders sizes", () => {
    const facets = buildFacets(products);
    expect(facets.map((f) => f.id)).toEqual(["processor", "generation", "memory", "storage"]);
    expect(facets[0]!.values).toEqual([
      { value: "Core i5", count: 2 },
      { value: "Core i7", count: 1 },
    ]);
    expect(facets[1]!.values.map((v) => v.value)).toEqual(["6th Gen", "12th Gen"]);
    expect(facets[2]!.values.map((v) => v.value)).toEqual(["8 GB", "16 GB"]);
    expect(facets[3]!.values.map((v) => v.value)).toEqual(["256 GB SSD", "512 GB SSD", "1 TB SSD"]);
  });

  it("filters by the clean value, whatever the case in the link", () => {
    const facets = buildFacets(products);
    const q = parseListingQuery({ generation: "6TH GEN", bogus: "x" }, facets);
    expect(q.attrs).toEqual({ generation: ["6th Gen"] });
    expect(
      applyListingQuery(products, q, facets)
        .map((p) => p.id)
        .sort(),
    ).toEqual(["a", "b"]);
  });
});
