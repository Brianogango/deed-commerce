import { describe, expect, it } from "vitest";

import { availability, currentPrice } from "@/lib/catalog";
import { mockMenuDepartments, mockProducts } from "@/lib/erp/mock-data";
import { parseProductList } from "@/lib/erp/parse";
import type { MenuDepartment } from "@/lib/erp/types";
import { editDistance, runSearch, suggest } from "@/lib/search";

const products = parseProductList(mockProducts);
const departments = mockMenuDepartments.map((d) => {
  const inDept = products.filter((p) => p.departmentSlug === d.slug);
  const categories = [...new Map(inDept.map((p) => [p.categorySlug, p.categoryName])).entries()].map(([slug, name]) => ({ slug, name, count: inDept.filter((p) => p.categorySlug === slug).length }));
  return { ...d, navLabel: d.navLabel ?? d.name, inBar: true, groups: [], count: inDept.length, categories } as unknown as MenuDepartment;
});
const names = (q: string) => runSearch(products, q, Date.now()).results.map((p) => `${p.departmentSlug}: ${p.name}`);

describe("search ranking and spelling (A1.6)", () => {
  it("puts the main product above its parts and supplies", () => {
    expect(names("laptop under 30000")[0]).toMatch(/^laptops:/);
    expect(names("printer").findIndex((n) => /ink bottle/i.test(n))).toBeGreaterThan(names("printer").findIndex((n) => /EcoTank L3250/.test(n)));
    const tp = names("thinkpad");
    expect(tp[0]).toMatch(/^laptops: Lenovo ThinkPad/);
  });

  it("keeps the price ceiling", () => {
    for (const p of runSearch(products, "laptop under 30000").results) expect(currentPrice(p)).toBeLessThanOrEqual(30000);
  });

  it("corrects a slip against the catalogue's own words, and says so", () => {
    const r = runSearch(products, "elitebok");
    expect(r.corrected?.to).toBe("elitebook");
    expect(r.results.length).toBeGreaterThan(0);
    expect(r.results.every((p) => /elitebook/i.test(p.name))).toBe(true);
    expect(editDistance("thinkpda", "thinkpad")).toBe(1);
  });

  it("finds a department by its shop word, and Wi-Fi however it is spelled", () => {
    expect(names("cctv").some((n) => n.startsWith("cctv-security:"))).toBe(true);
    expect(names("wi-fi 6 router")).toEqual(names("wifi 6 router"));
    expect(names("routers")).toEqual(names("router"));
  });

  it("still finds nothing rather than inventing a match", () => {
    expect(runSearch(products, "macbook pro m3").results).toEqual([]);
  });

  it("suggests as you type: an unfinished word is completed, sold-out items left out", () => {
    const s = suggest(products, departments, "thinkp");
    expect(s.products[0]?.name).toMatch(/ThinkPad/);
    const byId = new Map(products.map((p) => [p.id, p]));
    for (const x of s.products) expect(availability(byId.get(x.id)!).orderable || availability(byId.get(x.id)!).askForPrice).toBe(true);
    expect(suggest(products, departments, "print").categories.some((c) => /Printers/.test(c.name))).toBe(true);
  });

  it("never matches antivirus for cctv, and separates laptop models from explicit part searches", () => {
    expect(names("cctv").every((n) => !/kaspersky|antivirus|internet security/i.test(n))).toBe(true);
    const r = names("thinkpad");
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((n) => n.startsWith("laptops:"))).toBe(true);
    expect(names("thinkpad keyboard").some((n) => /keyboard/i.test(n))).toBe(true);
  });
});

it("matches any Business family and keeps laptop budget results orderable", () => {
  const business = runSearch(products, "thinkpad elitebook latitude probook").results;
  expect(business.length).toBeGreaterThan(0);
  for (const p of business) {
    expect(p.departmentSlug).toBe("laptops");
    expect(p.name).toMatch(/thinkpad|elitebook|latitude|probook/i);
  }
  const budget = runSearch(products, "laptop under 30k").results;
  expect(budget.length).toBeGreaterThan(0);
  for (const p of budget) {
    expect(p.departmentSlug).toBe("laptops");
    expect(availability(p).orderable).toBe(true);
    expect(currentPrice(p)).toBeLessThanOrEqual(30000);
  }
});

describe("laptop searches list computers only", () => {
  const base = products.find((p) => p.departmentSlug === "laptops" && /thinkpad|elitebook|latitude|probook/i.test(p.name))!;
  const battery = { ...base, id: "bat", slug: "bat", name: "Replacement Battery for Lenovo ThinkPad T480", attributes: {} };
  const charger = { ...base, id: "chg", slug: "chg", name: "Lenovo ThinkPad 65W Charger", attributes: {} };
  const noKeyboard = { ...base, id: "nec", slug: "nec", name: "Lenovo ThinkPad 10 2-in-1, Core i5, 8GB RAM, 128GB SSD, No Keyboard" };
  const list = [...products, battery, charger, noKeyboard];

  it("keeps batteries and chargers filed under Laptops out of the business list", () => {
    const ids = runSearch(list, "thinkpad elitebook latitude probook").results.map((p) => p.id);
    expect(ids).not.toContain("bat");
    expect(ids).not.toContain("chg");
    // RAM, SSD and "No Keyboard" in a laptop's own name don't make it a part.
    expect(ids).toContain("nec");
  });

  it("separates model searches from explicit spare part requests", () => {
    const ids = (q: string) => runSearch(list, q).results.map((p) => p.id);
    expect(ids("thinkpad")).toContain("nec");
    expect(ids("thinkpad")).not.toContain("bat");
    expect(ids("thinkpad")).not.toContain("chg");
    expect(ids("thinkpad battery")).toContain("bat");
    expect(ids("thinkpad charger")).toContain("chg");
  });

  it("does the same for a plain laptop search", () => {
    const ids = runSearch(list, "thinkpad laptop").results.map((p) => p.id);
    expect(ids).not.toContain("bat");
    expect(ids).toContain("nec");
  });
});
