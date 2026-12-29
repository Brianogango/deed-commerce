import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { mockProducts } from "@/lib/erp/mock-data";
import { parseProductList } from "@/lib/erp/parse";
import { CARDS_AT_ONCE, applyListingQuery, brandFacet, buildFacets, cardsToShow, liveCounts, oneCardPerModel, parseListingQuery } from "@/lib/catalog";

const NOW = Date.parse("2026-12-30T08:00:00Z");
const products = parseProductList(mockProducts);

describe("the numbers next to each filter option", () => {
  const facets = [...buildFacets(products), brandFacet(oneCardPerModel(products, NOW))];
  const brand = facets.at(-1)!.values[0]?.value ?? "";
  const first = facets.find((f) => f.id !== "brand" && f.values.length > 1);
  const cases: Record<string, Record<string, string | string[]>> = {
    "no filter": {},
    "sold out shown": { sold: "1" },
    "a brand": { brand },
    "a price band": { min: "25000", max: "60000" },
    "on sale": { sale: "1" },
    "in stock": { stock: "today" },
    ...(first ? { "one option of a filter": { [first.id]: first.values[0]!.value }, "two options of a filter and a brand": { [first.id]: [first.values[0]!.value, first.values[1]!.value], brand } } : {}),
  };

  // What ticking an option would show, worked out the long way: run the list with only that option chosen in its filter.
  it.each(Object.entries(cases))("say what ticking the option would show (%s)", (_name, params) => {
    const q = parseListingQuery(params, facets, false);
    const live = liveCounts(products, q, facets, NOW);
    let checked = 0;
    for (const f of facets) {
      for (const v of f.values) {
        const only = f.id === "brand" ? { ...q, brands: [v.value] } : { ...q, attrs: { ...q.attrs, [f.id]: [v.value] } };
        const expected = oneCardPerModel(applyListingQuery(products, only, facets, NOW), NOW).length;
        const got = live.facets.find((x) => x.id === f.id)?.values.find((x) => x.value === v.value)?.count ?? 0;
        expect(got, `${f.id} = ${v.value}`).toBe(expected);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(5);
    for (const [slug, n] of Object.entries(live.categories)) {
      expect(n, `category ${slug}`).toBe(oneCardPerModel(applyListingQuery(products, { ...q, category: slug }, facets, NOW), NOW).length);
    }
  });
});

describe("how many cards a list draws", () => {
  it("draws 48 at first, or all of a shorter list", () => {
    expect(CARDS_AT_ONCE).toBe(48);
    expect(cardsToShow(undefined, 150)).toBe(48);
    expect(cardsToShow(undefined, 12)).toBe(12);
    expect(cardsToShow(undefined, 0)).toBe(0);
  });

  it("draws what the address asks for, never fewer than 48 and never more than there is", () => {
    expect(cardsToShow("96", 150)).toBe(96);
    expect(cardsToShow("144", 150)).toBe(144);
    expect(cardsToShow("500", 150)).toBe(150);
    expect(cardsToShow(["96", "10"], 150)).toBe(96);
    expect(cardsToShow("10", 150)).toBe(48);
    expect(cardsToShow("abc", 150)).toBe(48);
    expect(cardsToShow("-5", 150)).toBe(48);
    expect(cardsToShow("1e9", 5000)).toBe(960);
  });
});
