import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe("what the law and our own policies say", () => {
  it("the privacy policy has the same sections and points in both languages", () => {
    const [en, sw] = src("app/[lang]/privacy/page.tsx").split("\n  sw: {");
    const ids = (s: string) => [...s.matchAll(/id: "([a-z]+)"/g)].map((m) => m[1]);
    expect(ids(sw!)).toEqual(ids(en!));
    // Sections with a list say the same number of things.
    const points = (s: string) => s.split('id: "').slice(1).filter((x) => x.includes("list: [")).map((x) => count(x.slice(x.indexOf("list: [")), /^ {10}"/gm));
    expect(points(sw!)).toEqual(points(en!));
  });
  it("names everyone outside Kenya who handles customer data", () => {
    const [en, sw] = src("app/[lang]/privacy/page.tsx").split("\n  sw: {");
    for (const who of ["Contabo", "Telerivet", "Anthropic", "Google", "WhatsApp"]) {
      expect(en!.slice(en!.indexOf('id: "abroad"'), en!.indexOf('id: "keep"'))).toContain(who);
      expect(sw!.slice(sw!.indexOf('id: "abroad"'), sw!.indexOf('id: "keep"'))).toContain(who);
    }
  });
  it("asks the customer to accept the terms beside the pay button", () => {
    const form = src("components/checkout/CheckoutForm.tsx");
    expect(form).toContain('href="/terms"');
    expect(form).toContain('href="/privacy"');
  });
  it("never says a KRA invoice has already been issued or sent", () => {
    for (const f of ["lib/i18n/en.ts", "lib/orders.ts", "lib/receipt-pdf.ts"]) expect(src(f).replace(/\/\*[^]*?\*\//g, "")).not.toMatch(/eTIMS receipt is on its way|once KRA has issued|eTIMS receipt by SMS/);
  });
});

describe("the seller's details", () => {
  it("uses the shop's own address when LEGAL_ADDRESS only names the town", async () => {
    vi.resetModules();
    vi.doMock("@/lib/erp/client", () => ({ getLocations: async () => [{ id: "s", name: "Deed shop", kind: "shop", address: "Sanlam House, Suite 103", town: "Nairobi", lat: -1.2, lng: 36.8, hours: [] }] }));
    const { seller } = await import("@/lib/seller");
    expect(await seller()).toMatchObject({ name: "Deed Technologies Ltd", address: "Sanlam House, Suite 103, Nairobi, Kenya" });
  });
});
