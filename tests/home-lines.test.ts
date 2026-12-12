import { describe, expect, it } from "vitest";

import type { MenuDepartment, Product } from "@/lib/erp/types";
import { homeLines, lineOf } from "@/lib/home-lines";

const cat = (departmentSlug: string, categorySlug: string, categoryName: string) => ({ departmentSlug, categorySlug, categoryName });

describe("home moving rows: lines", () => {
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
  const depts = [{ slug: "laptops", name: "Laptops", kind: "products" }, { slug: "misc", name: "Misc", kind: "products" }, { slug: "it", name: "IT services", kind: "services" }] as MenuDepartment[];

  it("puts the lines in order, gives the big ones a row each, and shares one row among the small ones", () => {
    const list = [
      ...[1, 2, 3, 4].map((i) => product(`lap${i}`, cat("laptops", "new-laptops", "New laptops"))),
      ...[1, 2, 3].map((i) => product(`ups${i}`, cat("networking", "ups", "UPS"))),
      product("mon1", cat("desktops-monitors", "monitors", "Monitors")),
      product("gad1", cat("misc", "gadgets", "Gadgets")),
      product("svc1", cat("it", "setup", "Laptop setup")),
    ];
    const lines = homeLines(list, depts, Date.now());
    expect(lines.map((l) => l.key)).toEqual(["power", "laptops", "more"]);
    expect(lines[0]?.href).toBe("/c/networking?category=ups");
    const more = lines[2]!;
    expect(more.products.map((p) => p.id).sort()).toEqual(["gad1", "mon1"]);
    expect(lines.flatMap((l) => l.products).some((p) => p.id === "svc1")).toBe(false);
  });
});
