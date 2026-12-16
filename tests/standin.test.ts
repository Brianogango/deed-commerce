import { describe, expect, it } from "vitest";

import type { Product } from "@/lib/erp/types";
import { displayImages, placeholderIcon } from "@/lib/standin";

const p = (name: string, categoryName: string, departmentSlug = "parts-accessories") => ({ name, categoryName, departmentSlug, images: [] }) as unknown as Product;
const drawing = (x: Product) => displayImages(x)[0]?.url;

describe("illustrations while a product has no photo", () => {
  it("never shows a drawing of something else", () => {
    for (const x of [
      p("African print laptop sleeve 15.6\"", "Laptop accessories"),
      p("Bluetooth speakers", "Audio"),
      p("HDMI cable 5m", "Cables"),
      p("Kingston A400 SATA SSD 480GB", "Storage"),
      p("H110 motherboard", "Laptop parts"),
      p("Starlink standard kit", "Networking", "networking"),
      p("Kaspersky Internet Security 1 user", "Software", "software"),
      p("Epson 103 Ink Bottle", "Printers", "printers-scanners"),
    ]) {
      expect(drawing(x), x.name).toBeUndefined();
    }
  });

  it("keeps the drawings that fit", () => {
    expect(drawing(p("Kingston 8GB DDR4 laptop RAM", "Laptop parts"))).toMatch(/part-/);
    expect(drawing(p("HP EliteBook 840 G5 i5 8GB 256GB SSD with charger", "Laptops", "laptops"))).toMatch(/laptop-/);
  });

  it("picks an icon from the name", () => {
    expect(placeholderIcon(p("Laptop sleeve", "Bags"))).toBe("briefcase");
    expect(placeholderIcon(p("Kaspersky Internet Security", "Software"))).toBe("shield-halved");
    expect(placeholderIcon(p("Epson 103 Ink Bottle", "Ink"))).toBe("droplet");
  });
});

it("uses one illustration only for empty galleries and deduplicates actual images", () => {
  const product = p("ThinkPad", "Laptops", "laptops");
  expect(displayImages(product).length).toBe(1);
  const image = { url: "/catalog-photos/front.jpg", alt: "Front", width: 500, height: 500 };
  expect(displayImages({ ...product, images: [image, image] })).toEqual([image]);
});
