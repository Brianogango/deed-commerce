import { afterEach, describe, expect, it, vi } from "vitest";

import { mockProducts } from "@/lib/erp/mock-data";
import { parseProductList } from "@/lib/erp/parse";
import type { Product } from "@/lib/erp/types";
import { feedItems } from "@/lib/feeds";
import { renewedName, shortName } from "@/lib/page-title";
import { makerCodes } from "@/lib/product-codes";

const all = parseProductList(mockProducts);
const unit = all.find((p) => p.mode === "deed_renewed")!;
const stocked = all.find((p) => p.mode === "new_stocked" && p.departmentSlug !== "software")!;
const named = (name: string, specs: [string, string][]): Product => ({ ...unit, name, specs: specs.map(([label, value]) => ({ label, value })) });

describe("names for search results and the feed", () => {
  it("says a renewed laptop's build once", () => {
    expect(renewedName(named('Lenovo ThinkPad L490 - 8th Gen - Intel Core i5 - 16GB RAM 256GB SSD - 14" — 8th Gen Intel Core i5, 16GB RAM, 256GB SSD', [["Processor", "Intel Core i5, 8th Gen"], ["Memory", "16 GB"], ["Storage", "256 GB SSD"]]))).toBe("Lenovo ThinkPad L490 Core i5 8th Gen 16GB RAM 256GB SSD");
    expect(renewedName(named("HP EliteBook 845 G7 - AMD Ryzen 5 PRO 4650U, 8GB RAM, 256GB SSD — AMD Ryzen 5, 8GB RAM, 256GB SSD", [["Processor", "AMD Ryzen 5"], ["Memory", "8 GB"], ["Storage", "256 GB SSD"]]))).toBe("HP EliteBook 845 G7 Ryzen 5 8GB RAM 256GB SSD");
    expect(renewedName(named("NEC VersaPro 2-in-1 - 7th Gen Intel Core i5, 4GB RAM, 128GB SSD, Stylus, No Keyboard", [["Processor", "Intel Core i5, 7th Gen"]]))).toBe("NEC VersaPro 2-in-1 Core i5 7th Gen (no keyboard)");
  });
  it("shortens a name that runs on, and leaves the rest alone", () => {
    expect(shortName("Epson 103 Ink Bottle - Cyan")).toBe("Epson 103 Ink Bottle - Cyan");
    const long = shortName('HP 200 G2i 14, Intel Core 3 100U, 8GB DDR5 5200 (1 x 8GB), 512GB PCIe NVMe SSD, FreeDOS, 14" FHD, No ODD');
    expect(long).toMatch(/^HP 200 G2i 14, Intel Core 3 100U, 8GB DDR5 5200/);
    expect(long.length).toBeLessThanOrEqual(75);
  });
});

describe("model numbers in names", () => {
  const item = (id: string, name: string, brand: string): Product => ({ ...stocked, id, slug: id, name, brand, specs: [], images: [{ url: "/p.jpg", alt: "", width: 1, height: 1 }] }) as Product;
  it("uses the number a maker's name ends with", () => {
    expect(makerCodes(item("a", "Dell USB Mouse - MS116", "Dell")).mpn).toBe("MS116");
    expect(makerCodes(item("a", "Ugreen 12000mAh 100W Fast Charging Power Bank - PB724", "Ugreen")).mpn).toBe("PB724");
  });
  it("never takes a size, or a part that may only fit the brand", () => {
    expect(makerCodes(item("a", "SanDisk Cruzer Blade - 64GB", "SanDisk")).mpn).toBeUndefined();
    expect(makerCodes(item("a", "HP EliteBook 820 G1 Battery - SB03XL", "HP")).mpn).toBeUndefined();
    expect(makerCodes(item("a", "Generic Cable - AB123", "Generic")).mpn).toBeUndefined();
  });
  it("gives no number that several listings share", () => {
    const list = feedItems([item("a", "Ugreen Mouse Pink - MU105", "Ugreen"), item("b", "Ugreen Mouse Blue - MU105", "Ugreen"), item("c", "Dell USB Mouse - MS116", "Dell")]);
    expect(list.map((i) => i.mpn)).toEqual([undefined, undefined, "MS116"]);
  });
});

describe("robots", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it("keeps agents' own pages out of search, not the page for new agents", async () => {
    vi.resetModules(); vi.stubEnv("SITE_ENV", "production");
    const rules = (await import("@/app/robots")).default().rules as { disallow: string[] }[];
    const blocked = (path: string) => rules[0]!.disallow.some((d) => (d.endsWith("$") ? path === d.slice(0, -1) : path.startsWith(d)));
    expect(blocked("/xpress/apply")).toBe(false);
    expect(blocked("/xpress/app")).toBe(true);
    expect(blocked("/xpress/app/sell")).toBe(true);
  });
});
