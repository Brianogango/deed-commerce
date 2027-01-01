import { afterEach, describe, expect, it, vi } from "vitest";
import { brandOf } from "@/lib/erp/from-erp";

import { mockDeliveryRates } from "@/lib/erp/mock-delivery-rates";
import { mockProducts } from "@/lib/erp/mock-data";
import { parseProductList } from "@/lib/erp/parse";
import type { Product } from "@/lib/erp/types";
import { merchantFeedXml } from "@/lib/feeds";
import { makerCodes, validGtin } from "@/lib/product-codes";
import { productLd } from "@/lib/structured-data";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const item = (name: string, brand: string, specs: Record<string, string>) =>
  ({ id: "x1", slug: "x", mode: "new_stocked", name, brand, brandSlug: brand.toLowerCase(), departmentSlug: "parts-accessories", categorySlug: "c", categoryName: "Parts", description: "", keySpecs: [], attributes: {}, specs: Object.entries(specs).map(([label, value]) => ({ label, value })), inTheBox: [], price: 900, stock: [{ locationId: "l", locationName: "Shop", quantity: 3 }], warranty: { months: 1, provider: "deed" }, worksWith: [], updatedAt: "2026-11-30T00:00:00Z", images: [{ url: "/p.jpg" }] }) as unknown as Product;

describe("maker's codes", () => {
  it("gives real part numbers, in the maker's own form", () => {
    expect(makerCodes(item("HP 136A toner", "HP", { "Part number": "W1360A" }))).toEqual({ brand: "HP", mpn: "W1360A" });
    expect(makerCodes(item("Lenovo neo 50t", "Lenovo", { "Part number": "12UD009XUM" })).mpn).toBe("12UD009XUM");
    expect(makerCodes(item("Logitech M185", "Logitech", { "Part number": "910005823" })).mpn).toBe("910-005823");
    expect(makerCodes(item("TP-Link UB500 adapter", "TP-Link", { "Part number": "UB500" })).mpn).toBe("UB500");
  });
  it("leaves out the vendor's own codes and placeholder brands", () => {
    expect(makerCodes(item("HP 65W Type-C adapter", "HP", { "Part number": "HP65WTYPECADA" })).mpn).toBeUndefined();
    expect(makerCodes(item("Samsung DDR3 4GB", "Samsung", { "Part number": "SAMLAPDDR34GB1600" })).mpn).toBeUndefined();
    expect(makerCodes(item("3-pin power cable", "Generic", { "Part number": "POWERCAB3PIN" }))).toEqual({});
  });
  it("takes a barcode only when its check digit is right", () => {
    expect(validGtin("4006381333931")).toBe("4006381333931");
    expect(validGtin("4006381333932")).toBeUndefined();
    expect(validGtin("12345")).toBeUndefined();
  });
});

describe("Merchant feed identifiers", () => {
  it("says a product has no code only when that's true, and never calls Generic a brand", () => {
    const hp = merchantFeedXml([item("HP 136A toner", "HP", { "Part number": "W1360A" })]);
    expect(hp).toContain("<g:mpn>W1360A</g:mpn>");
    expect(hp).not.toContain("identifier_exists");
    const plain = merchantFeedXml([item("3-pin power cable", "Generic", {})]);
    expect(plain).toContain("<g:identifier_exists>no</g:identifier_exists>");
    expect(plain).not.toContain("g:brand");
    expect(merchantFeedXml([item("HP adapter", "HP", {})])).not.toContain("identifier_exists");
  });
  it("quotes no delivery price, since it depends on the place", () => {
    expect(merchantFeedXml([item("HP 136A toner", "HP", {})])).not.toContain("g:shipping");
  });
});

describe("product structured data", () => {
  const products = parseProductList(mockProducts);
  it("gives the ERP's own delivery range", () => {
    const fees = mockDeliveryRates.map((r) => r.price).filter((n) => n > 0);
    const ship = (productLd(products[0]!, undefined, mockDeliveryRates) as Json).offers.shippingDetails;
    expect(ship.shippingRate).toMatchObject({ minValue: Math.min(...fees), maxValue: Math.max(...fees), currency: "KES" });
  });
  it("gives no price for an item whose price must be asked for", () => {
    const ask = { ...products.find((p) => p.mode === "new_stocked")!, mode: "new_vendor", stock: [], vendorOption: { orderable: false } } as unknown as Product;
    expect((productLd(ask) as Json).offers).toBeUndefined();
  });
});

describe("Kiswahili pages in search", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it("lets translated pages be indexed, and nothing on a test site", async () => {
    vi.resetModules(); vi.stubEnv("SITE_ENV", "production");
    let m = await import("@/lib/i18n");
    expect(m.pageMeta("sw", "/deals").robots).toEqual({ index: true, follow: true });
    expect(m.pageMeta("en", "/deals").robots).toEqual({ index: true, follow: true });
    vi.resetModules(); vi.stubEnv("SITE_ENV", "staging"); vi.stubEnv("ALLOW_INDEXING", "");
    m = await import("@/lib/i18n");
    expect(m.pageMeta("sw", "/deals").robots).toEqual({ index: false, follow: false });
  });
});

it("recognises the Epson cartridge with a printer compatibility list, but not a generic refill", () => {
  const name = "INK CART EPSON 101 Black for L4150, L4160, L6160 - 127ml - C13T03V14A";
  const brand = brandOf({ name, specs: {} });
  expect(brand).toBe("Epson");
  const p = item(name, brand, { "Part number": "SUPPLIERONLY" });
  expect(merchantFeedXml([p])).toContain("<g:mpn>C13T03V14A</g:mpn>");
  expect(productLd(p)).toMatchObject({ mpn: "C13T03V14A" });
  expect(brandOf({ name: "Compatible " + name, specs: {} })).toBe("Generic");
  expect(brandOf({ name: "Ink cartridge for Epson C13T03V14A", specs: {} })).toBe("Generic");
});

it("uses valid manufacturer fields without turning a SKU or zero placeholder into a barcode", () => {
  const p = item("HP 136A toner", "HP", { "Manufacturer Part Number": "W1360A", Barcode: "0000000000000", "EAN-13": "4006381333931" });
  expect(makerCodes(p)).toEqual({ brand: "HP", mpn: "W1360A", gtin: "4006381333931" });
  expect(makerCodes(item("USB cable", "Generic", { SKU: "4006381333931", GTIN: "0000000000000" }))).toEqual({});
});
