import { describe, expect, it } from "vitest";

import { parseHomeSlides, slideProduct, storeLink } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";

const NOW = Date.parse("2026-12-09T10:00:00Z");
const slide = (over: Record<string, unknown> = {}) => ({ id: "s1", title: "Black November", link: "/deals", ...over });

describe("home slides from the ERP (A1.2)", () => {
  it("keeps links inside the store", () => {
    expect(storeLink("/deals")).toBe("/deals");
    expect(storeLink("/lipa-pole-pole?product=x")).toBe("/lipa-pole-pole?product=x");
    expect(storeLink("//evil.example/deals")).toBeUndefined();
    expect(storeLink("https://evil.example/deals")).toBeUndefined();
    expect(storeLink("javascript:alert(1)")).toBeUndefined();
    expect(storeLink("http://localhost:3000/trade-in")).toBe("/trade-in");
  });

  it("drops slides without a title or a store link", () => {
    const out = parseHomeSlides([slide(), slide({ id: "s2", title: "" }), slide({ id: "s3", link: "https://evil.example" })], NOW);
    expect(out.map((s) => s.id)).toEqual(["s1"]);
  });

  it("shows only slides live now, in order, at most six", () => {
    const body = {
      items: [
        slide({ id: "late", order: 9 }),
        slide({ id: "first", order: 1 }),
        slide({ id: "future", startsAt: "2026-12-20T00:00:00Z" }),
        slide({ id: "over", endsAt: "2026-12-01T00:00:00Z" }),
        slide({ id: "off", active: false }),
        ...Array.from({ length: 6 }, (_, i) => slide({ id: `n${i}`, order: 2 + i })),
      ],
    };
    const out = parseHomeSlides(body, NOW);
    expect(out).toHaveLength(6);
    expect(out[0]!.id).toBe("first");
    expect(out.map((s) => s.id)).not.toContain("future");
    expect(out.map((s) => s.id)).not.toContain("over");
    expect(out.map((s) => s.id)).not.toContain("off");
  });

  it("fills sensible defaults", () => {
    const [s] = parseHomeSlides([slide({ tone: "campaign" })], NOW);
    expect(s).toMatchObject({ label: "Black November", tone: "campaign" });
    // No button text: the page says "Shop now" in the shopper's language.
    expect(s!.button).toBeUndefined();
    expect(parseHomeSlides([slide({ tone: "neon" })], NOW)[0]!.tone).toBe("light");
  });

  it("uses the Kiswahili copy on /sw, field by field, and English where it is missing", () => {
    const body = [slide({ text: "Up to 30% off", button: "Shop the sale", sw: { title: "Novemba Nyeusi", button: "Nunua kwa ofa" } })];
    expect(parseHomeSlides(body, NOW, "sw")[0]).toMatchObject({ title: "Novemba Nyeusi", label: "Novemba Nyeusi", button: "Nunua kwa ofa", text: "Up to 30% off" });
    expect(parseHomeSlides(body, NOW, "en")[0]).toMatchObject({ title: "Black November", button: "Shop the sale" });
    expect(parseHomeSlides([slide()], NOW, "sw")[0]!.title).toBe("Black November");
  });

  it("puts slides without an order after the ordered ones", () => {
    const out = parseHomeSlides([slide({ id: "none" }), slide({ id: "two", order: 2 }), slide({ id: "zero", order: 0 }), slide({ id: "blank", order: "" })], NOW);
    expect(out.map((s) => s.id)).toEqual(["zero", "two", "none", "blank"]);
  });

  it("hides a slide whose start or end can't be read", () => {
    expect(parseHomeSlides([slide({ endsAt: "31/12/2026" })], NOW)).toEqual([]);
    expect(parseHomeSlides([slide({ startsAt: "soon" })], NOW)).toEqual([]);
    expect(parseHomeSlides([slide({ startsAt: null, endsAt: "" })], NOW)).toHaveLength(1);
  });

  it("finds the slide's product by listing or ERP product id, only while on sale", () => {
    const p = (id: string, price: number) => ({ id, price }) as unknown as Product;
    const sellable = [p("lap~u1", 52000), p("lap~u2", 48000), p("mouse", 900)];
    const price = (x: Product) => x.price;
    expect(slideProduct("mouse", sellable, price)?.id).toBe("mouse");
    expect(slideProduct("lap~u1", sellable, price)?.id).toBe("lap~u1");
    // A renewed laptop named by its ERP product id: the cheapest tested unit on sale.
    expect(slideProduct("lap", sellable, price)?.id).toBe("lap~u2");
    // Sold, or not in the catalogue: the slide shows no product.
    expect(slideProduct("sold", sellable, price)).toBeUndefined();
    expect(slideProduct(undefined, sellable, price)).toBeUndefined();
  });
});
