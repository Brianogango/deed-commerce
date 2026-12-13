import { describe, expect, it } from "vitest";

import type { MenuDepartment, Product } from "@/lib/erp/types";
import { homeLines, lineOf } from "@/lib/home-lines";

const cat = (departmentSlug: string, categorySlug: string, categoryName: string) => ({ departmentSlug, categorySlug, categoryName });

describe("home aisles: lines", () => {
  it("puts ink and toner with printers, even when the ERP filed them as parts", () => {
    expect(lineOf({ ...cat("parts-accessories", "laptop-parts", "Laptop parts"), name: "Epson 103 Ink Bottle" })).toBe("printers");
    expect(lineOf({ ...cat("other", "spares", "Spares"), name: "HP 85A Toner Cartridge" })).toBe("printers");
    expect(lineOf({ ...cat("parts-accessories", "laptop-parts", "Laptop parts"), name: "HP 840 G3 hinge" })).toBe("parts");
  });

  it("finds the line from the category, wherever the ERP filed it", () => {
    expect(lineOf(cat("networking", "ups", "UPS"))).toBe("power");
    expect(lineOf(cat("power", "inverters", "Inverters"))).toBe("power");
    expect(lineOf(cat("desktops-monitors", "monitors", "Monitors"))).toBe("monitors");
    expect(lineOf(cat("desktops-monitors", "desktops", "Desktops"))).toBe("desktops");
    expect(lineOf(cat("computers", "cpus", "CPUs"))).toBe("desktops");
    expect(lineOf(cat("laptops", "renewed-laptops", "Renewed laptops"))).toBe("laptops");
    expect(lineOf(cat("parts-accessories", "laptop-accessories", "Laptop accessories"))).toBe("accessories");
    expect(lineOf(cat("parts-accessories", "ram-and-ssds", "RAM and SSDs"))).toBe("storage");
    expect(lineOf(cat("parts-accessories", "laptop-parts", "Laptop parts"))).toBe("parts");
    expect(lineOf(cat("printers-scanners", "toner-and-ink", "Toner and ink"))).toBe("printers");
  });
  it("uses the department when the category says nothing (a brand or model name)", () => {
    expect(lineOf(cat("laptops", "thinkpad", "ThinkPad"), "Laptops")).toBe("laptops");
    expect(lineOf(cat("misc", "gadgets", "Gadgets"), "Misc")).toBeUndefined();
  });

  const product = (id: string, c: ReturnType<typeof cat>, price = 1000) =>
    ({ id, slug: id, name: id, mode: "new_stocked", price, stock: [{ qty: 5 }], images: [], keySpecs: [], attributes: {}, ...c }) as unknown as Product;
  const depts = [
    { slug: "laptops", name: "Laptops", kind: "products" },
    { slug: "networking", name: "Networking", kind: "products" },
    { slug: "desktops-monitors", name: "Desktops & monitors", kind: "products" },
    { slug: "misc", name: "Misc", kind: "products" },
    { slug: "it", name: "IT services", kind: "services" },
  ] as MenuDepartment[];

  it("links a line whose department isn't in the shop menu to a search, never to a missing page", () => {
    const lines = homeLines([product("x1", cat("other", "spares", "Spares"))], depts, Date.now());
    expect(lines[0]?.href).toBe("/search?q=Spares");
    expect(lines[0]?.categories[0]?.href).toBe("/search?q=Spares");
  });

  it("orders the lines (power backup first), with chips, a link, and a from price; services stay out", () => {
    const list = [
      product("lap1", cat("laptops", "new-laptops", "New laptops"), 40000),
      product("lap2", cat("laptops", "renewed-laptops", "Renewed laptops"), 30000),
      product("ups1", cat("networking", "ups", "UPS"), 9000),
      product("mon1", cat("desktops-monitors", "monitors", "Monitors")),
      product("gad1", cat("misc", "gadgets", "Gadgets")),
      product("svc1", cat("it", "setup", "Laptop setup")),
    ];
    const lines = homeLines(list, depts, Date.now());
    expect(lines.map((l) => l.key)).toEqual(["power", "monitors", "laptops", "cat:gadgets"]);
    expect(lines[0]?.href).toBe("/c/networking?category=ups");
    const laptops = lines[2]!;
    expect(laptops.href).toBe("/c/laptops");
    expect(laptops.categories.map((c) => c.name).sort()).toEqual(["New laptops", "Renewed laptops"]);
    expect(laptops.from).toBe(30000);
    expect(lines[3]?.name).toBe("Gadgets");
    expect(lines.flatMap((l) => l.products).some((p) => p.id === "svc1")).toBe(false);
  });
});
