import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { db } from "@/lib/db";
import { createErpOrder, mockConfirmVendor, requestMpesaPayment } from "@/lib/erp/commerce";
import { createPlan, getPlan, mockPlanPriceChange, mockSettleTopUp, pendingRise, topUpPlan } from "@/lib/erp/plans";
import { mockQuote } from "@/lib/erp/tradeins";
import { signedUploadUrl, verifyUploadSignature } from "@/lib/uploads";
import { reserveVendorItem } from "@/lib/vendor-orders";

beforeAll(() => {
  delete process.env.ERP_BASE_URL;
});

describe("partner items (§3, §4, A2.8)", () => {
  let customerId = "";
  beforeAll(async () => {
    customerId = (await db.customer.create({ data: { phone: `+2547${Date.now().toString().slice(-8)}`, firstName: "Vendor" } })).id;
  });
  afterAll(async () => {
    const orders = await db.order.findMany({ where: { customerId }, select: { id: true } });
    await db.orderEvent.deleteMany({ where: { orderId: { in: orders.map((o) => o.id) } } });
    await db.orderItem.deleteMany({ where: { orderId: { in: orders.map((o) => o.id) } } });
    await db.order.deleteMany({ where: { customerId } });
    await db.customer.delete({ where: { id: customerId } });
  });

  it("a held vendor offer can never be reserved or bought", async () => {
    const r = await reserveVendorItem(customerId, { productId: "v-apc-ups-1500", quantity: 1, fulfilment: "collect", locationId: "loc-shop" });
    expect(r.ok).toBe(false);
    expect(await db.order.count({ where: { customerId } })).toBe(0);
  });

  it("an available partner item is reserved without payment", async () => {
    const r = await reserveVendorItem(customerId, { productId: "v-hp-m404dw", quantity: 1, fulfilment: "collect", locationId: "loc-shop" });
    expect(r.ok).toBe(true);
    const o = await db.order.findFirstOrThrow({ where: { customerId } });
    expect(o.state).toBe("AWAITING_VENDOR_CONFIRMATION");
    expect(o.total).toBe(46800);
  });

  it("no payment prompt can go out before the partner confirms", async () => {
    const { erpOrderId } = await createErpOrder({ idempotencyKey: `v-${Date.now()}`, confirmThenPay: true, storeOrderNumber: "DC-V1", customer: { phone: "+254700000000", name: "T" }, fulfilment: { type: "collect", locationId: "loc-shop" }, lines: [{ productId: "v-hp-m404dw", quantity: 1, unitPrice: 46800 }], total: 46800 });
    await expect(requestMpesaPayment({ erpOrderId, orderNumber: "DC-V1", phone: "+254700000000", amount: 46800 })).rejects.toThrow();
    const e = mockConfirmVendor(erpOrderId, "available");
    expect(e?.state).toBe("awaiting_payment");
    expect(e?.priceValidUntil).toBeDefined();
    const pay = await requestMpesaPayment({ erpOrderId, orderNumber: "DC-V1", phone: "+254700000000", amount: 46800 });
    expect(pay.paymentRef).toMatch(/^pay_/);
  });
});

describe("Lipa Pole Pole (§5, A1.18, A3.7)", () => {
  it("saves toward a specification; drops lower the target, rises wait for a choice; paid in full completes", async () => {
    const plan = await createPlan({ customerRef: "c1", phone: "+254711000111", referenceProductId: "r-845g7-3a9", amount: 5000, frequency: "weekly" });
    expect(plan.spec.note).toMatch(/Any unit meeting this grade/);
    expect(plan.saved).toBe(0);
    const start = plan.target;

    await topUpPlan(plan.planId, "+254711000111", 5000);
    expect((await getPlan(plan.planId))!.pendingPaymentRef).toBeDefined();
    mockSettleTopUp(plan.planId, "booked");
    expect((await getPlan(plan.planId))!.saved).toBe(5000);

    await mockPlanPriceChange(plan.planId, -2500);
    expect((await getPlan(plan.planId))!.target).toBe(start - 2500);

    await mockPlanPriceChange(plan.planId, 4000);
    const risen = (await getPlan(plan.planId))!;
    expect(risen.target).toBe(start - 2500);
    expect(pendingRise(risen)).toBe(4000);

    await topUpPlan(plan.planId, "+254711000111", 100000);
    mockSettleTopUp(plan.planId, "booked");
    const done = (await getPlan(plan.planId))!;
    expect(done.state).toBe("completed");
    expect(done.saved).toBe(done.target);
  });

  it("refuses top-ups under KES 500", async () => {
    const plan = await createPlan({ customerRef: "c2", phone: "+254711000112", referenceProductId: "r-845g7-3a9", amount: 500, frequency: "monthly" });
    await expect(topUpPlan(plan.planId, "+254711000112", 300)).rejects.toThrow();
  });
});

describe("trade-in quotes (A1.15)", () => {
  const d = { brand: "Lenovo", model: "ThinkPad T470", memory: "8 GB" };
  it("good > fair > poor; no power or no charger lower it; store credit is +10%", () => {
    const good = mockQuote(d, { condition: "good", powersOn: true, charger: true });
    const fair = mockQuote(d, { condition: "fair", powersOn: true, charger: true });
    const poor = mockQuote(d, { condition: "poor", powersOn: true, charger: true });
    expect(good.indicative).toBeGreaterThan(fair.indicative);
    expect(fair.indicative).toBeGreaterThan(poor.indicative);
    expect(mockQuote(d, { condition: "good", powersOn: false, charger: true }).indicative).toBeLessThan(good.indicative);
    expect(mockQuote(d, { condition: "good", powersOn: true, charger: false }).indicative).toBeLessThan(good.indicative);
    expect(good.storeCredit).toBe(Math.round((good.indicative * 1.1) / 100) * 100);
  });
});

describe("signed photo links for ERP staff", () => {
  it("verify, and expire", () => {
    const url = new URL(signedUploadUrl("abc123", Date.now()));
    expect(verifyUploadSignature("abc123", url.searchParams.get("exp"), url.searchParams.get("sig"))).toBe(true);
    expect(verifyUploadSignature("other", url.searchParams.get("exp"), url.searchParams.get("sig"))).toBe(false);
    const old = new URL(signedUploadUrl("abc123", Date.now() - 40 * 86_400_000));
    expect(verifyUploadSignature("abc123", old.searchParams.get("exp"), old.searchParams.get("sig"))).toBe(false);
  });
});

afterAll(async () => {
  await db.$disconnect();
});
