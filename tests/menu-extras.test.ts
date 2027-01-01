import { describe, expect, it } from "vitest";

import { availability } from "@/lib/catalog";
import { getMenu, getProducts } from "@/lib/erp/client";
import type { MenuDepartment, Product } from "@/lib/erp/types";
import { parseMenu } from "@/lib/erp/parse";
import { departmentExtras } from "@/lib/menu-extras";

describe("menu panels: photos, prices, brands and a top pick from the catalogue", () => {
  it("fills each group with what it sells and the department with its brands", async () => {
    const [menu, products] = await Promise.all([getMenu(), getProducts()]);
    const now = Date.now();
    const printers = menu.departments.find((d) => d.groups.some((g) => g.name === "Printers"))!;
    const extras = departmentExtras(printers, products, now);
    const g = extras.groups[printers.groups.findIndex((x) => x.name === "Printers")]!;
    expect(g.fromPrice).toBeGreaterThan(0);
    expect(g.photo?.departmentSlug).toBe(printers.slug);
    expect(extras.brands.length).toBeGreaterThan(0);
    expect(extras.brands.map((b) => b.count)).toEqual([...extras.brands.map((b) => b.count)].sort((a, b) => b - a));
    // the top pick comes from the department's main line (printers), not its ink
    expect(g.categorySlugs).toContain(extras.topPick?.categorySlug);
  });

  it("uses the ERP's brands with logos when it sends them, made absolute, and drops bad entries", async () => {
    const stocked = (await getProducts()).find((p) => p.id === "p-hp-250-g9")!;
    process.env.ERP_BASE_URL = "https://erp.example";
    try {
      const menu = parseMenu({
        departments: [
          { id: "printers", label: "Printers", kind: "products", groups: [{ label: "Scanners", items: 1, categories: [] }], categories: [],
            brands: [{ name: "HP", items: 4, logo: "/uploads/hp.svg" }, { name: "Epson", items: 1, logo: "javascript:alert(1)" }, { name: "" }, null] },
        ],
      });
      expect(menu.departments[0]!.brands).toEqual([{ name: "HP", count: 4, logo: "https://erp.example/uploads/hp.svg" }, { name: "Epson", count: 1 }]);
      const dept = menu.departments[0]!;
      expect(departmentExtras(dept, [], Date.now()).brands).toEqual([]);
      // Preserve the ERP logo but count only orderable models.
      const extras = departmentExtras(dept, [{ ...stocked, departmentSlug: dept.slug }], Date.now());
      expect(extras.brands[0]).toEqual({ name: "HP", count: 1, logo: "https://erp.example/uploads/hp.svg" });
      // a heading alone points at its own category
      expect(extras.groups[0]!.categorySlugs).toEqual(["scanners"]);
    } finally {
      delete process.env.ERP_BASE_URL;
    }
  });
});

describe("types of item in a department", () => {
  it("lists them with their count and lowest price, and only when there are at least two", async () => {
    const [menu, products] = await Promise.all([getMenu(), getProducts()]);
    const dept = menu.departments.find((d) => d.slug === "networking")!;
    const base = products.find((p) => availability(p).orderable && p.mode !== "deed_renewed")!;
    const item = (id: string, name: string, price: number): Product => ({ ...base, id, slug: id, name, price, campaign: undefined, departmentSlug: "networking", categorySlug: "networking", categoryName: "Networking" });
    const d = { ...dept, groups: [{ name: "Networking", slug: "networking", count: 3, categories: [] }] } as unknown as MenuDepartment;
    const two = departmentExtras(d, [item("a", "TP-Link Router C24", 3500), item("b", "TP-Link Router C20", 2500), item("c", "TP-Link 8-Port Switch", 1500)], Date.now());
    expect(two.groups[0]!.kinds).toMatchObject([{ name: "Routers & gateways", count: 2, fromPrice: 2500, href: "/c/networking?kind=Routers%20%26%20gateways" }, { name: "Switches & PoE", count: 1 }]);
    expect(departmentExtras(d, [item("a", "TP-Link Router C24", 3500)], Date.now()).groups[0]!.kinds).toEqual([]);
  });
});
