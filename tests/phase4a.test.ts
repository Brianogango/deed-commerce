import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
const sms: { to: string; text: string }[] = [];
vi.mock("@/lib/sms", () => ({ sendSms: async (to: string, text: string) => void sms.push({ to, text }), smsConfigured: () => false, devLastCode: () => undefined }));

import { currentPrice } from "@/lib/catalog";
import { db } from "@/lib/db";
import { getProducts, mockSetPrice } from "@/lib/erp/client";
import { resolvePrefs, savePrefs } from "@/lib/messages";
import { sendReviewRequests } from "@/lib/reviews";
import { checkPriceAlerts, setAlert, toggleSaved } from "@/lib/saved";

describe("message preferences (A3.11, §20)", () => {
  it("defaults follow the design; order and collection messages can't be switched off", () => {
    const p = resolvePrefs({ orders: [], collection: [], repairs: ["email"] }, false);
    expect(p.orders).toEqual(["sms", "whatsapp", "email"]);
    expect(p.collection).toEqual(["sms"]);
    expect(p.repairs).toEqual(["email"]);
    expect(p.savings).toEqual(["sms", "whatsapp"]);
    expect(p.reviews).toEqual(["sms", "email"]);
  });
  it("offers need consent", () => {
    expect(resolvePrefs({ offers: ["sms"] }, false).offers).toEqual([]);
    expect(resolvePrefs({ offers: ["sms"] }, true).offers).toEqual(["sms"]);
  });
});

describe("with the database", () => {
  const stamp = String(Date.now());
  let customerId = "";
  let orderId = "";
  let productId = "";
  beforeAll(async () => {
    delete process.env.ERP_BASE_URL;
    const c = await db.customer.create({ data: { phone: `+2547${stamp.slice(-8)}`, firstName: "Wanjiku" } });
    customerId = c.id;
    productId = (await getProducts()).find((p) => p.mode === "new_stocked" && p.stock.some((s) => s.quantity > 0))!.id;
  });
  afterAll(async () => {
    await db.wishlistItem.deleteMany({ where: { customerId } });
    if (orderId) {
      await db.orderEvent.deleteMany({ where: { orderId } });
      await db.order.delete({ where: { id: orderId } });
    }
    await db.customer.delete({ where: { id: customerId } });
    await db.$disconnect();
  });

  it("saving offers consent for offers only when a channel is chosen, and records when", async () => {
    await savePrefs(customerId, { offers: ["whatsapp"], reviews: [] });
    let c = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
    expect(c.marketingConsent).toBe(true);
    expect(c.marketingConsentAt).not.toBeNull();
    await savePrefs(customerId, { offers: [], reviews: ["sms"], price_alerts: ["sms"] });
    c = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
    expect(c.marketingConsent).toBe(false);
    expect(resolvePrefs(c.messagePrefs, c.marketingConsent).reviews).toEqual(["sms"]);
  });

  it("a price alert texts once per drop, and again only if it falls further", async () => {
    expect(await toggleSaved(customerId, productId)).toEqual({ saved: true });
    const p = (await getProducts()).find((x) => x.id === productId)!;
    const now = currentPrice(p);
    expect(await setAlert(customerId, productId, now + 100)).toMatchObject({ ok: false });
    expect(await setAlert(customerId, productId, now - 1000)).toMatchObject({ ok: true });

    sms.length = 0;
    expect(await checkPriceAlerts([productId])).toBe(0);
    mockSetPrice(productId, now - 1500);
    expect(await checkPriceAlerts([productId])).toBe(1);
    expect(sms[0]!.text).toContain("below your alert");
    expect(await checkPriceAlerts([productId])).toBe(0);
    mockSetPrice(productId, now - 2500);
    expect(await checkPriceAlerts([productId])).toBe(1);
    // Opting out of price alerts stops the SMS.
    await savePrefs(customerId, { reviews: ["sms"], price_alerts: [] });
    mockSetPrice(productId, now - 3500);
    sms.length = 0;
    await checkPriceAlerts([productId]);
    expect(sms).toHaveLength(0);
    await savePrefs(customerId, { reviews: ["sms"], price_alerts: ["sms"] });
    mockSetPrice(productId, now);
  });

  it("asks for a review once, a few days after collection, unless the customer opted out", async () => {
    const o = await db.order.create({
      data: {
        number: `DC-V${stamp.slice(-6)}`,
        customerId,
        state: "COLLECTED",
        fulfilment: "COLLECT",
        contactName: "Wanjiku",
        contactPhone: `+2547${stamp.slice(-8)}`,
        subtotal: 1000,
        total: 1000,
        idempotencyKey: `v-${stamp}`,
        paidAt: new Date(),
        items: { create: { erpProductId: productId, sellingMode: "NEW_STOCKED", name: "Test item", quantity: 1, unitPrice: 1000, lineTotal: 1000, warrantyMonths: 12, warrantyProvider: "manufacturer" } },
        events: { create: { state: "COLLECTED", note: "Collected", occurredAt: new Date(Date.now() - 4 * 86_400_000) } },
      },
    });
    orderId = o.id;
    sms.length = 0;
    await sendReviewRequests();
    expect(sms.filter((m) => m.text.includes("review"))).toHaveLength(1);
    await sendReviewRequests();
    expect(sms.filter((m) => m.text.includes("review"))).toHaveLength(1);
  });
});
