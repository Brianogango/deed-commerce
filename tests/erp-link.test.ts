import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import { forgetSharedCatalogue, getLocations, getMenu, getProduct, getProducts } from "@/lib/erp/client";

/**
 * Replies in the shape the Deed ERP's code sends them today
 * (deed-erp: app/api/public/v1/commerce/*, lib/commerce/catalog*.ts, lib/commerce/menu.ts).
 */
const BASE = "https://test-erp.example";
const THINKPAD = "11111111-1111-4111-8111-111111111111";
const HP = "22222222-2222-4222-8222-222222222222";
const CABLE = "33333333-3333-4333-8333-333333333333";

const menu = {
  departments: [
    {
      id: "laptops",
      label: "Laptops",
      icon: "laptop",
      kind: "products",
      blurb: null,
      navLabel: "Laptops",
      inBar: true,
      items: 4,
      groups: [{ label: "Laptops", items: 4, categories: [{ name: "Refurbished Laptops", items: 1 }, { name: "New Laptops", items: 3 }] }],
      categories: [{ name: "Refurbished Laptops", items: 1 }, { name: "New Laptops", items: 3 }],
    },
  ],
  meta: { configured: true, generatedAt: "2026-12-07T09:00:00.000Z" },
};

const thinkpad = {
  id: THINKPAD,
  sku: "TP-T480",
  name: "Lenovo ThinkPad T480",
  description: "Business laptop",
  category: "Refurbished Laptops",
  productType: "refurbished",
  specs: { brand: "Lenovo", cpu: "Core i5 8th Gen", ram: "16 GB", storage: "512 GB SSD", screen: '14" Full HD' },
  price: 37500,
  currency: "KES",
  dealPrice: null,
  warrantyMonths: null,
  serialTracked: true,
  stock: { warehouse: 1, shop: 1, total: 2 },
  inStock: true,
  images: [{ url: `/api/public/v1/products/${THINKPAD}/images/1`, role: "front" }],
  updatedAt: "2026-12-06T10:00:00.000Z",
};
const units = [
  { unitId: "ser-1", serial: "••7F2", location: "shop", price: 36500, grade: "A", batteryHealth: 91, storageHealth: 98, checksPassed: 2, checksTotal: 2, checks: [{ label: "Keyboard", result: "pass" }, { label: "Webcam", result: "pass" }, { label: "Fingerprint", result: "na" }], cosmeticNotes: ["Light scuff on lid"], testedAt: "2026-11-24T08:00:00.000Z", specs: "Core i5, 16 GB, 512 GB", accessories: ["Charger"], batteryCycles: 312, installs: { os: "Windows 11 Pro", osActivated: true, drivers: true, office: false } },
  // Not bench-tested yet: not listed.
  { unitId: "ser-2", serial: "••9K1", location: "warehouse", price: 37500, grade: null, batteryHealth: null, storageHealth: null, checksPassed: 0, checksTotal: 0, checks: [], cosmeticNotes: [], testedAt: null, specs: null, accessories: [] },
  // Tested without a storage health figure (optional on the bench): listed, without one.
  { unitId: "ser-3", serial: "••4M8", location: "warehouse", price: 35500, grade: "B", batteryHealth: 70, storageHealth: null, checksPassed: 2, checksTotal: 2, checks: [{ label: "Keyboard", result: "pass" }], cosmeticNotes: [], testedAt: "2026-11-25T08:00:00.000Z", specs: null, accessories: [] },
  // Same checks but below the published Grade B minimum.
  { unitId: "ser-4", serial: "••6N9", location: "warehouse", price: 35500, grade: "B", batteryHealth: 69, storageHealth: null, checksPassed: 2, checksTotal: 2, checks: [{ label: "Keyboard", result: "pass" }], cosmeticNotes: [], testedAt: "2026-11-25T08:00:00.000Z", specs: null, accessories: [] },
];
const hp = {
  id: HP,
  sku: "HP-250",
  name: "HP 250 G9 Core i5 8GB 512GB",
  description: "",
  category: "New Laptops",
  productType: "new",
  specs: { Processor: "Core i5 12th Gen", Memory: "8 GB" },
  price: 52000,
  currency: "KES",
  dealPrice: null,
  warrantyMonths: 12,
  serialTracked: true,
  stock: { warehouse: 2, shop: 1, total: 3 },
  inStock: true,
  images: [],
  updatedAt: "2026-12-06T10:00:00.000Z",
};
// Refurbished but not serial-tracked: the store can't show it unit by unit.
const cable = { ...hp, id: CABLE, name: "Refurbished cable", productType: "refurbished", serialTracked: false, category: "Accessories" };

const calls: { url: string; auth: string | null }[] = [];
// Set to make the next product-list request answer 429, as the ERP does past 120 requests a minute.
let tooMany = 0;
const realFetch = globalThis.fetch;

beforeAll(() => {
  process.env.ERP_BASE_URL = BASE;
  process.env.ERP_API_KEY = "dpk_test_key";
  process.env.STORE_LOCATIONS = JSON.stringify({ shop: { address: "Moi Avenue", town: "Nairobi", lat: -1.28, lng: 36.82, hours: [{ days: "Mon–Sat", hours: "8:30–18:30" }] } });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), auth: new Headers(init?.headers).get("authorization") });
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    const p = url.pathname.replace("/api/public/v1/commerce", "");
    if (p === "/menu") return reply(menu);
    if (p === "/products" && tooMany > 0) {
      tooMany--;
      return new Response(JSON.stringify({ error: "Rate limit exceeded — max 120 requests per minute" }), { status: 429, headers: { "Retry-After": "1" } });
    }
    if (p === "/products") return url.searchParams.get("page") === "1" ? reply({ items: [thinkpad, hp], pagination: { page: 1, pageSize: 100, total: 3, totalPages: 2 } }) : reply({ items: [cable], pagination: { page: 2, pageSize: 100, total: 3, totalPages: 2 } });
    if (p === `/products/${THINKPAD}`) return reply({ item: { ...thinkpad, units }, care: [], addons: [] });
    if (p === `/products/${HP}`) return reply({ item: hp, care: [], addons: [] });
    return reply({ error: "Not found" }, 404);
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
  delete process.env.ERP_BASE_URL;
  delete process.env.ERP_API_KEY;
  delete process.env.STORE_LOCATIONS;
});

describe("the store reads the Deed ERP's catalogue", () => {
  it("sends the store's key and reads the menu", async () => {
    const m = await getMenu();
    expect(m.departments[0]).toMatchObject({ slug: "laptops", name: "Laptops", inBar: true });
    expect(m.departments[0]!.categories.map((c) => c.slug)).toEqual(["refurbished-laptops", "new-laptops"]);
    expect(calls.every((c) => c.auth === "Bearer dpk_test_key")).toBe(true);
  });

  it("follows the ERP's pages; one listing per tested unit; new products with stock per collection point", async () => {
    const products = await getProducts();
    expect(calls.some((c) => c.url.includes("page=2"))).toBe(true);
    expect(products.map((p) => p.id).sort()).toEqual([HP, `${THINKPAD}~ser-1`, `${THINKPAD}~ser-3`].sort());
    expect(products.find((p) => p.id === `${THINKPAD}~ser-3`)!.unit!.passport).toMatchObject({ grade: "B", batteryHealthPct: 70, storageHealthPct: null });

    const unit = products.find((p) => p.id === `${THINKPAD}~ser-1`)!;
    expect(unit).toMatchObject({ name: "Lenovo ThinkPad T480 — Core i5, 16 GB, 512 GB", price: 36500, brand: "Lenovo", departmentSlug: "laptops", categorySlug: "refurbished-laptops", warranty: { months: 6, provider: "deed" } });
    expect(unit.unit).toMatchObject({ unitId: "ser-1", locationId: "shop", available: true, passport: { serialMasked: "••7F2", grade: "A", batteryHealthPct: 91, storageHealthPct: 98, cosmeticNotes: "Light scuff on lid" } });
    expect(unit.unit!.passport).toMatchObject({ batteryCycles: 312, inTheBox: ["Charger"], software: { os: "Windows 11 Pro", osActivated: true, office: false } });
    expect(products.find((p) => p.id === `${THINKPAD}~ser-3`)!.unit!.passport).not.toHaveProperty("inTheBox");
    expect(unit.unit!.passport.checks).toEqual([{ name: "Keyboard", passed: true }, { name: "Webcam", passed: true }]);
    expect(unit.images[0]!.url).toBe(`${BASE}/api/public/v1/products/${THINKPAD}/images/1`);
    expect(unit.attributes).toMatchObject({ processor: "Core i5 8th Gen", memory: "16 GB" });

    const fresh = products.find((p) => p.id === HP)!;
    expect(fresh).toMatchObject({ mode: "new_stocked", price: 52000, departmentSlug: "laptops", warranty: { months: 12, provider: "manufacturer" } });
    expect(fresh.stock).toEqual([
      { locationId: "shop", locationName: "Deed shop", quantity: 1 },
      { locationId: "warehouse", locationName: "Deed warehouse", quantity: 2 },
    ]);
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
  });

  it("a product page finds its exact unit; a unit that's gone is not found", async () => {
    const p = await getProduct(`${THINKPAD}~ser-1`);
    expect(p?.unit?.passport.serialMasked).toBe("••7F2");
    expect(await getProduct(`${THINKPAD}~ser-2`)).toBeNull();
    expect(await getProduct(`${THINKPAD}~ser-4`)).toBeNull();
    expect(await getProduct(`${THINKPAD}~gone`)).toBeNull();
    expect((await getProduct(HP))?.name).toBe("HP 250 G9 Core i5 8GB 512GB");
    expect(await getProduct("44444444-4444-4444-8444-444444444444")).toBeNull();
  });

  it("until the ERP serves /locations, its collection points come from STORE_LOCATIONS", async () => {
    const locations = await getLocations();
    expect(locations.map((l) => l.id)).toEqual(["shop", "warehouse"]);
    expect(locations[0]).toMatchObject({ name: "Deed shop", address: "Moi Avenue", hours: [{ days: "Mon–Sat", hours: "8:30–18:30" }] });
  });

  it("waits and tries again when the ERP says too many requests; pages rendered together share one read", async () => {
    forgetSharedCatalogue();
    calls.length = 0;
    tooMany = 1;
    const [a, b] = await Promise.all([getProducts(), getProducts()]);
    expect(a.length).toBe(3);
    expect(b.map((p) => p.id)).toEqual(a.map((p) => p.id));
    const firstPage = calls.filter((c) => c.url.includes("/products?") && c.url.includes("page=1"));
    expect(firstPage).toHaveLength(2); // one refused, one answered; the second getProducts() didn't ask again
    forgetSharedCatalogue();
  });
});
