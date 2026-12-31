import { describe, expect, it } from "vitest";

import { choicesFor, modelKey, oneCardPerModel } from "@/lib/catalog";
import { choiceCount, choiceOf } from "@/lib/choices";
import { mockProducts } from "@/lib/erp/mock-data";
import { parseProduct } from "@/lib/erp/parse";
import type { Product } from "@/lib/erp/types";

const base = mockProducts.find((p) => (p as Product).id === "p-epson-l3250") as Record<string, unknown>;
const item = (id: string, name: string, price = 1500, qty = 5): Product => {
  const p = parseProduct(structuredClone(base));
  return { ...p, id, slug: id, name, price, campaign: undefined, vendorOption: undefined, stock: p.stock.map((s, i) => ({ ...s, quantity: i ? 0 : qty })) };
};
const mice = [
  item("black", "Logitech M171 Wireless Mouse - Black - 910-004424", 1600),
  item("blue", "Logitech M171 Wireless Mouse - Blue - 910-004640", 1500),
  item("red", "Logitech M171 Wireless Mouse - Red - 910-004641", 1700, 0),
];

describe("one card for an item in several colours or lengths", () => {
  it("reads the item, its colour and its length from the name", () => {
    expect(choiceOf(mice[0]!)).toMatchObject({ name: "Logitech M171 Wireless Mouse", colour: "Black" });
    expect(choiceOf(item("c", "Cat6 Patch Cable 2m"))).toMatchObject({ length: "2 m" });
    expect(choiceOf(item("h", "WD Red 4TB NAS Hard Drive"))).toBeNull();
    expect(choiceOf(item("p", "Epson L3250 Printer"))).toBeNull();
  });

  it("shows one card, lets the customer choose, and says 'From' only when the price shown is the lowest", () => {
    const cards = oneCardPerModel([mice[1]!, mice[0]!, mice[2]!, item("x", "Logitech M185 Wireless Mouse - Black - 910-002235")]);
    expect(cards.map((c) => c.id)).toEqual(["blue", "x"]);
    expect(cards[0]!.choices).toMatchObject({ by: "colour", count: 3, name: "Logitech M171 Wireless Mouse", from: true });
    expect(cards[1]!.choices).toBeUndefined();
    expect(oneCardPerModel(mice)[0]!.choices!.from).toBe(false);
  });

  it("puts a colour that can be bought on the card before a sold-out one", () => {
    expect(oneCardPerModel([mice[2]!, mice[0]!])[0]!.id).toBe("black");
  });

  it("lists every choice on each one's own page, sold-out ones too", () => {
    const set = choicesFor(mice[2]!, mice)!;
    expect(set.items.map((i) => i.label).sort()).toEqual(["Black", "Blue", "Red"]);
    expect(set.items.some((i) => i.product.id === "red")).toBe(true);
  });

  it("puts lengths shortest first", () => {
    const cables = [item("a", "Cat6 Patch Cable 15m"), item("b", "Cat6 Patch Cable 2m"), item("c", "Cat6 Patch Cable 8m")];
    expect(choicesFor(cables[0]!, cables)!.items.map((i) => i.label)).toEqual(["2 m", "8 m", "15 m"]);
  });

  it("never joins the same item listed twice, a new one with a refurbished one, or items without choices", () => {
    const twice = [item("a", "HP 524da Monitor - Black - B11W5AS"), item("b", "HP 524da Monitor - Black - B11W5AT")];
    expect(oneCardPerModel(twice)).toHaveLength(2);
    expect(choicesFor(twice[0]!, twice)).toBeNull();
    expect(modelKey({ ...mice[0]!, mode: "vendor_refurbished" })).not.toBe(modelKey(mice[1]!));
  });

  it("counts in the customer's language", () => {
    expect(choiceCount({ by: "colour", count: 4 })).toBe("4 colours");
    expect(choiceCount({ by: "length", count: 3 }, "sw")).toBe("Urefu 3");
  });
});
