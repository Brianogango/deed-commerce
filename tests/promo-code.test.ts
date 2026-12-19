import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/db", () => ({ db: { review: { groupBy: async () => [] } } }));

import { getProducts } from "@/lib/erp/client";
import { availability } from "@/lib/catalog";
import { checkPromoCode, createHold } from "@/lib/erp/commerce";
import { linesVat } from "@/lib/business/vat";
import { normalisePromo } from "@/lib/promo";

// Runs on the sample catalogue (no ERP_BASE_URL), where DEED10 takes 10% off each item line.
beforeAll(() => {
  delete process.env.ERP_BASE_URL;
});

async function someLines() {
  const products = (await getProducts()).filter((p) => !p.unit && availability(p).orderable).slice(0, 2);
  expect(products.length).toBeGreaterThan(0);
  return products.map((p) => ({ productId: p.id, quantity: 1, upgradeOptionIds: [] as string[] }));
}

describe("promo codes", () => {
  it("normalises what the customer types", () => {
    expect(normalisePromo(" deed 10 ")).toBe("DEED10");
    expect(normalisePromo("x")).toBeNull();
    expect(normalisePromo("DROP;TABLE")).toBeNull();
  });

  it("prices the same at the check as when the stock is held, so checkout's total matches", async () => {
    const lines = await someLines();
    const req = { customerPhone: "254712345678", customerRef: "c1", method: "mpesa" as const, lines };
    const plain = await createHold({ ...req });
    const check = await checkPromoCode({ ...req, code: "deed10" });
    const held = await createHold({ ...req, promoCode: "DEED10" });
    if (!("hold" in plain) || !("hold" in held) || !check.valid) throw new Error("expected a hold and a valid code");
    expect(check.total).toBe(held.hold.total);
    expect(linesVat(check.lines)).toBe(linesVat(held.hold.lines));
    expect(held.hold.discount).toBe(plain.hold.total - held.hold.total);
    expect(held.hold.discount).toBeGreaterThan(0);
    expect(held.hold.promoCode).toBe("DEED10");
  });

  it("refuses an unknown code at the check and at the hold", async () => {
    const lines = await someLines();
    const req = { customerPhone: "254712345678", customerRef: "c2", method: "mpesa" as const, lines };
    expect(await checkPromoCode({ ...req, code: "NOPE" })).toMatchObject({ valid: false });
    expect(await createHold({ ...req, promoCode: "NOPE" })).toMatchObject({ refusal: { reason: "promo_invalid" } });
  });
});
