import { describe, expect, it } from "vitest";
import { keyFeatures, productKind } from "@/lib/key-features";
import { specSheet } from "@/lib/spec-sheet";

const v = (p: Parameters<typeof keyFeatures>[0]) => keyFeatures(p).map((f) => f.value);

describe("key features by kind", () => {
  it("monitor: size, resolution, ports, stand and speakers, not just the screen size", () => {
    const p = { name: 'HP Series 5 Pro 524da 23.8" FHD Monitor - Integrated Speakers - Height/Tilt Adjustable - HDMI, VGA, Audio Ports', categoryName: "Monitors", specs: [] };
    expect(productKind(p)).toBe("monitor");
    expect(v(p)).toEqual(['23.8"', "Full HD 1080p", "HDMI, VGA", "Adjustable height, tilt", "Built-in speakers"]);
  });

  it("printer: ink tank, colour, functions, connectivity, duplex", () => {
    const l3250 = { name: "Epson EcoTank L3250 A4 Colour Ink Tank Printer - Print, Copy, Scan - Wi-Fi, Borderless Printing", categoryName: "Printers", specs: [] };
    expect(v(l3250)).toEqual(["Ink tank", "Colour", "Print, Copy, Scan", "Wi-Fi", "Up to A4", "Borderless photo printing"]);
    const m2170 = { name: "Epson EcoTank M2170 A4 Monochrome Ink Tank Printer - Print, Copy, Scan - Wi-Fi, Ethernet, USB - Auto Duplex", categoryName: "Printers", specs: [] };
    expect(v(m2170).slice(0, 5)).toEqual(["Ink tank", "Black and white", "Print, Copy, Scan", "Wi-Fi, Ethernet, USB", "Automatic two-sided printing"]);
  });

  it("laptops keep the processor, memory and storage sheet", () => {
    expect(keyFeatures({ name: "HP EliteBook 840 G8", categoryName: "Laptops", specs: [] })).toEqual([]);
  });

  it("a spec row from the ERP wins over the text", () => {
    const p = { name: "Dell 24 Monitor P2422H", categoryName: "Monitors", specs: [{ label: "Resolution", value: "1920 × 1080" }, { label: "Screen", value: '23.8"' }] };
    expect(v(p).slice(0, 2)).toEqual(['23.8"', "1920 × 1080"]);
  });

  it("the product page lists the monitor's features and nothing it already says", () => {
    const s = specSheet({ name: 'HP Series 5 Pro 524da 23.8" FHD Monitor - Integrated Speakers - Height/Tilt Adjustable - HDMI, VGA, Audio Ports', categoryName: "Monitors", departmentSlug: "desktops-monitors", specs: [], description: "" });
    expect(s.key.map((k) => k.label)).toEqual(["Screen", "Resolution", "Ports", "Stand", "Audio"]);
    expect(s.features).toEqual(["Audio Ports"]);
  });
});

import { setupFor } from "@/lib/recommend";
import type { Product } from "@/lib/erp/types";

const item = (id: string, name: string, categoryName: string, departmentSlug: string): Product =>
  ({ id, name, categoryName, departmentSlug, mode: "new_stocked", brand: name.split(" ")[0], addOnIds: [], worksWith: [], soldLast7Days: 0, price: 1000, stock: [{ locationId: "l", locationName: "Nairobi", quantity: 5 }], images: [], specs: [], keySpecs: [] }) as unknown as Product;

describe("goes well with, by kind", () => {
  const all = [
    item("m1", 'HP Series 5 Pro 524da 23.8" FHD Monitor', "Monitors", "desktops-monitors"),
    item("m2", 'Dell 24" Monitor P2422H', "Monitors", "desktops-monitors"),
    item("c1", "HDMI Cable 1.8m", "Cables", "parts-accessories"),
    item("a1", "Single Monitor Arm Desk Mount", "Accessories", "parts-accessories"),
    item("k1", "Logitech MK270 Wireless Keyboard and Mouse Combo", "Keyboards", "parts-accessories"),
    item("p1", "Epson EcoTank L3250 A4 Colour Ink Tank Printer", "Printers", "printers-scanners"),
    item("r1", "Double A A4 Paper Ream 80gsm", "Stationery", "parts-accessories"),
  ];
  it("a monitor gets a cable, an arm and a keyboard, never another monitor", () => {
    const got = setupFor(all[0]!, all).map((i) => i.product.id);
    expect(got).toEqual(expect.arrayContaining(["c1", "a1", "k1"]));
    expect(got).not.toContain("m2");
  });
  it("a printer gets paper", () => {
    expect(setupFor(all[5]!, all).map((i) => i.slot)).toContain("paper");
  });
});

import { budgetBands } from "@/lib/menu-extras";

describe("menu budget bands", () => {
  it("splits a department's prices at round numbers, each band linking to a price filter", () => {
    const b = budgetBands("laptops", [11500, 21500, 21500, 28000, 30000, 37000, 45000, 65000, 118000]);
    expect(b.length).toBeGreaterThanOrEqual(2);
    expect(b[0]).toMatchObject({ href: expect.stringMatching(/^\/c\/laptops\?max=\d+$/) });
    expect(b[b.length - 1]!.href).toMatch(/min=\d+$/);
  });
  it("gives no bands for a handful of products", () => {
    expect(budgetBands("software", [5000, 6000])).toEqual([]);
  });
});

import { titleParts } from "@/lib/catalog";

describe("product page heading", () => {
  it("shows the model, then each build point once", () => {
    const t = titleParts('HP ProBook 640 G5 - Intel Core i5 8th Gen - 16GB RAM - 512GB SSD - 14" FHD Display — 8th Gen Intel Core i5, 16GB RAM, 512GB SSD');
    expect(t.model).toBe("HP ProBook 640 G5");
    expect(t.build).toBe('Intel Core i5 8th Gen · 16GB RAM · 512GB SSD · 14" FHD Display');
  });
});
