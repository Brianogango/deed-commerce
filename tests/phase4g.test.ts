import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
const sms: { to: string; text: string }[] = [];
vi.mock("@/lib/sms", () => ({ sendSms: async (to: string, text: string) => void sms.push({ to, text }), smsConfigured: () => false, devLastCode: () => undefined }));

import { db } from "@/lib/db";
import { getProduct } from "@/lib/erp/client";
import { createErpOrder, createHold, mockSetPaymentOutcome } from "@/lib/erp/commerce";
import { getFinancing, getFinancingOffers, mockDecide, mockSettle, partnerUrlAllowed, startFinancing } from "@/lib/erp/financing";
import { applyFinancingState, myFinancing, payDeposit } from "@/lib/financing";
import { resendPrompt } from "@/lib/orders";

beforeAll(() => {
  delete process.env.ERP_BASE_URL;
});

describe("pay later offers (A3.8)", () => {
  it("only where a partner accepts the basket", async () => {
    expect(await getFinancingOffers({ lines: [{ productId: "p-hp-250-g9", quantity: 1 }], total: 52_000 })).toEqual([{ partnerId: "partner-a", partnerName: "Partner A", minDepositPct: 20 }]);
    // Software, parts, very small or very large baskets: no partner.
    expect(await getFinancingOffers({ lines: [{ productId: "p-office-2024-hb", quantity: 1 }], total: 30_000 })).toEqual([]);
    expect(await getFinancingOffers({ lines: [{ productId: "p-kingston-16gb", quantity: 1 }], total: 12_000 })).toEqual([]);
    expect(await getFinancingOffers({ lines: [{ productId: "p-hp-250-g9", quantity: 1 }], total: 5_000 })).toEqual([]);
    expect(await getFinancingOffers({ lines: [{ productId: "p-hp-250-g9", quantity: 10 }], total: 520_000 })).toEqual([]);
  });

  it("the partner's page must be https on a host we expect", () => {
    process.env.FINANCING_PARTNER_HOSTS = "apply.partner-a.example";
    expect(partnerUrlAllowed("https://apply.partner-a.example/app/1")).toBe(true);
    expect(partnerUrlAllowed("http://apply.partner-a.example/app/1")).toBe(false);
    expect(partnerUrlAllowed("https://evil.example/app/1")).toBe(false);
    expect(partnerUrlAllowed("/relative")).toBe(false);
    delete process.env.FINANCING_PARTNER_HOSTS;
  });
});

describe("with the database", () => {
  const stamp = String(Date.now());
  const phone = `+2547${stamp.slice(-8)}`;
  let customerId = "";
  let orderId = "";
  let number = "";
  let appId = "";
  let erpApp = "";

  beforeAll(async () => {
    customerId = (await db.customer.create({ data: { phone, firstName: "Wanjiku" } })).id;
    const p = (await getProduct("p-hp-250-g9"))!;
    const held = await createHold({ customerPhone: phone, customerRef: customerId, method: "mpesa", lines: [{ productId: p.id, quantity: 1, upgradeOptionIds: [] }] });
    if (!("hold" in held)) throw new Error("no hold");
    number = `DC-T${stamp.slice(-6)}`;
    const { erpOrderId } = await createErpOrder({ idempotencyKey: randomUUID(), holdId: held.hold.holdId, storeOrderNumber: number, customer: { phone, name: "Wanjiku" }, fulfilment: { type: "collect", locationId: "loc-1" }, lines: held.hold.lines, total: held.hold.total });
    const order = await db.order.create({
      data: { number, customerId, state: "AWAITING_PAYMENT", fulfilment: "COLLECT", contactName: "Wanjiku", contactPhone: phone, subtotal: held.hold.total, total: held.hold.total, idempotencyKey: randomUUID(), erpHoldId: held.hold.holdId, erpSaleOrderId: erpOrderId, holdExpiresAt: new Date(held.hold.expiresAt) },
    });
    orderId = order.id;
    const f = await startFinancing({ erpOrderId, orderNumber: number, partnerId: "partner-a", customerPhone: phone, total: order.total, returnUrl: "http://x/account/financing" });
    expect(new Date(f.holdExpiresAt).getTime()).toBeGreaterThan(Date.now() + 47 * 3600_000);
    erpApp = f.applicationId;
    appId = (await db.financingApplication.create({ data: { customerId, orderId, erpApplicationId: erpApp, partnerName: "Partner A" } })).id;
  });

  afterAll(async () => {
    await db.order.deleteMany({ where: { customerId } });
    await db.customer.delete({ where: { id: customerId } }).catch(() => {});
  });

  it("no deposit before the partner approves; the deposit is the partner's figure", async () => {
    expect(await payDeposit(customerId, appId, phone)).toMatchObject({ ok: false, message: expect.stringContaining("approved") });
    mockDecide(erpApp, true);
    const s = (await getFinancing(erpApp))!;
    expect(s).toMatchObject({ state: "approved", partnerName: "Partner A", months: 6 });
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(s.depositAmount).toBe(Math.round((order.total * 0.2) / 10) * 10);
  });

  it("an order paid through the partner can't be paid in full by M-Pesa", async () => {
    expect(await resendPrompt(customerId, number)).toMatchObject({ ok: false, message: expect.stringContaining("pay-later") });
  });

  it("someone else can't pay or see the deposit", async () => {
    const other = await db.customer.create({ data: { phone: `+2541${stamp.slice(-8)}` } });
    expect(await payDeposit(other.id, appId, phone)).toMatchObject({ ok: false });
    expect(await myFinancing(other.id)).toEqual([]);
    await db.customer.delete({ where: { id: other.id } });
  });

  it("a booked deposit doesn't pay the order; the partner's settlement does, once", async () => {
    sms.length = 0;
    expect(await payDeposit(customerId, appId, phone)).toEqual({ ok: true });
    const ref = (await db.financingApplication.findUniqueOrThrow({ where: { id: appId } })).depositPaymentRef!;
    const pay = await db.payment.findUniqueOrThrow({ where: { erpPaymentRef: ref } });
    expect(pay.amount).toBe((await getFinancing(erpApp))!.depositAmount);
    mockSetPaymentOutcome(ref, "booked");
    let view = (await myFinancing(customerId))[0]!;
    expect(view.status!.state).toBe("deposit_paid");
    expect(view.orderState).toBe("AWAITING_PAYMENT");
    expect(sms.some((m) => m.text.includes("approved") && m.text.includes("/account/financing?order="))).toBe(true);

    mockSettle(erpApp);
    view = (await myFinancing(customerId))[0]!;
    expect(view.status!.state).toBe("settled");
    expect(view.orderState).toBe("PAID");
    const events = await db.orderEvent.findMany({ where: { orderId }, orderBy: { occurredAt: "asc" } });
    expect(events.map((e) => e.note)).toEqual(expect.arrayContaining([expect.stringContaining("Approved by Partner A"), expect.stringContaining("Deposit"), expect.stringContaining("Partner A paid Deed")]));
    // Applied once, however often the page is opened or the webhook repeats.
    await myFinancing(customerId);
    await applyFinancingState(erpApp, "settled");
    expect(await db.orderEvent.count({ where: { orderId, note: { contains: "paid Deed" } } })).toBe(1);
    expect(sms.filter((m) => m.text.includes("has paid for order"))).toHaveLength(1);
  });

  it("a decline releases the order and charges nothing", async () => {
    const o2 = await db.order.create({ data: { number: `${number}D`, customerId, state: "AWAITING_PAYMENT", fulfilment: "COLLECT", contactName: "W", contactPhone: phone, subtotal: 50_000, total: 50_000, idempotencyKey: randomUUID() } });
    await db.financingApplication.create({ data: { customerId, orderId: o2.id, erpApplicationId: `fin_test_${stamp}`, partnerName: "Partner A" } });
    sms.length = 0;
    await applyFinancingState(`fin_test_${stamp}`, "declined");
    expect((await db.order.findUniqueOrThrow({ where: { id: o2.id } })).state).toBe("DECLINED");
    expect(sms[0]!.text).toContain("Nothing was charged");
    // A late "settled" can't revive a declined order.
    await applyFinancingState(`fin_test_${stamp}`, "settled");
    expect((await db.order.findUniqueOrThrow({ where: { id: o2.id } })).state).toBe("DECLINED");
  });
});
