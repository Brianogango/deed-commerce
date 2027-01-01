import { describe, expect, it, vi } from "vitest";
import { applyListingQuery, buildFacets, parseListingQuery, studentLaptopsHref } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { inspectionChecks } from "@/lib/listing-details";
import { relatedTo } from "@/lib/recommend";
import { GET } from "@/app/api/cart/summary/route";
import { loadCart } from "@/lib/cart";

vi.mock("@/lib/cart", () => ({ loadCart: vi.fn() }));

describe("storefront shopping journey", () => {
  it("does not count a missing keyboard as a pass, and keeps failed checks visible", () => {
    expect(inspectionChecks("NEC VersaPro · No Keyboard", [
      { label: "Keyboard & touchpad", result: "pass" },
      { label: "Screen", result: "fail" },
      { label: "Battery", result: "pass" },
      { label: "DVD drive", result: "na" },
    ])).toEqual({
      checks: [{ name: "Screen", passed: false }, { name: "Battery", passed: true }],
      notApplicable: ["Keyboard & touchpad", "DVD drive"],
    });
    expect(inspectionChecks("With keyboard", [{ label: "Keyboard", result: "pass" }]).checks).toHaveLength(1);
  });

  it("applies the student budget and both healthy battery bands, even with one band in stock", async () => {
    const p = (await getProducts()).find(x => x.unit && x.departmentSlug === "laptops" && !x.campaign)!;
    const products = [70, 80, 93, 96].map((batteryHealthPct, i) => ({
      ...p, id: String(i), price: i === 3 ? 31000 : 25000,
      unit: { ...p.unit!, passport: { ...p.unit!.passport, batteryHealthPct } },
    }));
    const sp = new URL(studentLaptopsHref, "https://example.com").searchParams;
    const params = { max: sp.get("max")!, battery: sp.getAll("battery") };
    const filter = (all: typeof products) => {
      const facets = buildFacets(all);
      return applyListingQuery(all, parseListingQuery(params, facets), facets).map(x => x.id).sort();
    };
    expect(filter(products)).toEqual(["1", "2"]);
    expect(filter(products.slice(0, 1))).toEqual([]);
  });

  it("recommends keyboard sets instead of chargers, replacement parts or single mice", async () => {
    const p = (await getProducts()).find(x => x.mode === "new_stocked" && x.departmentSlug === "laptops")!;
    const [combo, ...all] = ["HP 230 Wireless Keyboard and Mouse Combo", "HP 840 G7 Backlight UK Keyboard", "HP Bluepin Charger", "HP S1000 Mouse", "Logitech MK270 Keyboard and Mouse"].map((name, i) => ({
      ...p, name, id: String(i), departmentSlug: "accessories", categoryName: "Accessories", categorySlug: "accessories",
    }));
    expect(relatedTo(combo!, all).map(x => x.id)).toEqual(["4"]);
  });

  it("serves an optimised cart thumbnail and both VAT totals", async () => {
    const p = (await getProducts()).find(x => x.unit)!;
    const product = { ...p, images: [{ url: "/catalog-photos/laptop.jpg", width: 800, height: 600, alt: "" }] };
    vi.mocked(loadCart).mockResolvedValueOnce({
      lines: [{ available: true, product, lineTotal: 16500, quantity: 1, href: "/renewed/example" }],
      total: 16500, itemCount: 1,
    } as unknown as Awaited<ReturnType<typeof loadCart>>);
    const response = await GET(new Request("https://example.com/api/cart/summary"));
    const summary = await response.json();
    expect(summary).toMatchObject({ total: 16500, withVat: 19140 });
    expect(summary.items[0].image).toContain("/_next/image?");
  });
});
