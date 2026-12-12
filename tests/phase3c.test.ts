import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { COURSES, sellUnlocked, submitQuiz } from "@/lib/academy";
import { commissionOn, nextPayoutDate, sendPaymentLink } from "@/lib/agent-app";
import { getAgentByPhone } from "@/lib/agents";
import { db } from "@/lib/db";
import { getProducts } from "@/lib/erp/client";
import { cardCheckoutUrlAllowed } from "@/lib/erp/commerce";
import { EXCHANGE_DAYS, exchangeWindow } from "@/lib/exchanges";
import { moderateReview, reviewKeyFor, submitReview, validateReview } from "@/lib/reviews";

const day = 86_400_000;

describe("card payments (§6)", () => {
  it("only sends customers to the provider's https page on an allowed host", () => {
    process.env.CARD_PROVIDER_HOSTS = "pay.provider.example, checkout.provider.example";
    expect(cardCheckoutUrlAllowed("https://pay.provider.example/session/abc")).toBe(true);
    expect(cardCheckoutUrlAllowed("https://CHECKOUT.provider.example/x")).toBe(true);
    expect(cardCheckoutUrlAllowed("http://pay.provider.example/session/abc")).toBe(false);
    expect(cardCheckoutUrlAllowed("https://pay.provider.example.evil.example/")).toBe(false);
    expect(cardCheckoutUrlAllowed("javascript:alert(1)")).toBe(false);
    expect(cardCheckoutUrlAllowed("/checkout/card-test/x")).toBe(false);
    delete process.env.CARD_PROVIDER_HOSTS;
    expect(cardCheckoutUrlAllowed("https://pay.provider.example/")).toBe(false);
  });
});

describe("verified reviews (§12)", () => {
  it("checks stars, length, and keeps phone numbers and links off public pages", () => {
    const ok = { rating: 5, title: "Great battery", body: "Lasts a full working day on the ThinkPad, very happy." };
    expect(validateReview(ok)).toEqual({});
    expect(validateReview({ ...ok, rating: 0 }).rating).toBeTruthy();
    expect(validateReview({ ...ok, rating: 4.5 }).rating).toBeTruthy();
    expect(validateReview({ ...ok, body: "Too short" }).body).toBeTruthy();
    expect(validateReview({ ...ok, body: "Call me on 0712 345 678 for a better deal than this" }).body).toMatch(/phone/);
    expect(validateReview({ ...ok, body: "Cheaper at www.example.com, check it out today please" }).body).toMatch(/links/);
  });
  it("pools renewed reviews per model, and the store key matches the order line's key", () => {
    expect(reviewKeyFor({ id: "r-1", name: "Lenovo ThinkPad T480 — Core i5 · 16 GB", unit: {} })).toBe("model:lenovo-thinkpad-t480");
    expect(reviewKeyFor({ erpProductId: "r-2", name: "Lenovo ThinkPad T480 · Grade B", sellingMode: "DEED_RENEWED" })).toBe("model:lenovo-thinkpad-t480");
    expect(reviewKeyFor({ id: "p-1", name: "Epson L3250" })).toBe("product:p-1");
    expect(reviewKeyFor({ erpProductId: "p-1", name: "Epson L3250", sellingMode: "NEW_STOCKED" })).toBe("product:p-1");
    // An order line carries its own id too; the key must still come from the product.
    expect(reviewKeyFor({ id: "line-9", erpProductId: "r-2", name: "Lenovo ThinkPad T480 · Grade A", sellingMode: "DEED_RENEWED" } as never)).toBe("model:lenovo-thinkpad-t480");
  });
});

describe("exchanges (A3.12) and agent earnings (A5.7)", () => {
  it("exchanges are open for 14 days after hand-over", () => {
    const handed = new Date("2026-12-01T10:00:00Z");
    expect(exchangeWindow(null).eligible).toBe(false);
    expect(exchangeWindow(handed, new Date(handed.getTime() + 13 * day)).eligible).toBe(true);
    expect(exchangeWindow(handed, new Date(handed.getTime() + (EXCHANGE_DAYS + 1) * day)).eligible).toBe(false);
  });
  it("commission is 1.5% and payouts run on Fridays", () => {
    expect(commissionOn(42_000)).toBe(630);
    expect(commissionOn(33_750)).toBe(506);
    expect(nextPayoutDate(new Date("2026-11-30T08:00:00Z")).getUTCDay()).toBe(5);
    expect(nextPayoutDate(new Date("2026-12-04T08:00:00Z")).toISOString().slice(0, 10)).toBe("2026-12-11");
  });
});

describe("with the database", () => {
  const stamp = Date.now();
  let customerId = "";
  let orderId = "";
  let itemId = "";
  let renewedName = "";
  beforeAll(async () => {
    delete process.env.ERP_BASE_URL;
    const renewed = (await getProducts()).find((p) => p.unit)!;
    renewedName = renewed.name;
    const c = await db.customer.create({ data: { phone: `+2547${String(stamp).slice(-8)}`, firstName: "Amina", lastName: "Otieno" } });
    customerId = c.id;
    const o = await db.order.create({
      data: {
        number: `DC-R${String(stamp).slice(-6)}`,
        customerId,
        state: "READY_TO_COLLECT",
        fulfilment: "COLLECT",
        contactName: "Amina Otieno",
        contactPhone: c.phone!,
        subtotal: renewed.price,
        total: renewed.price,
        idempotencyKey: `r-${stamp}`,
        paidAt: new Date(),
        items: { create: { erpProductId: renewed.id, sellingMode: "DEED_RENEWED", name: `${renewed.name.split(" — ")[0]} · Grade A`, quantity: 1, unitPrice: renewed.price, lineTotal: renewed.price, warrantyMonths: 6, warrantyProvider: "deed" } },
      },
      include: { items: true },
    });
    orderId = o.id;
    itemId = o.items[0]!.id;
  });
  afterAll(async () => {
    await db.review.deleteMany({ where: { customerId } });
    await db.orderEvent.deleteMany({ where: { orderId } });
    await db.order.delete({ where: { id: orderId } });
    await db.customer.delete({ where: { id: customerId } });
    await db.agentCourseProgress.deleteMany({ where: { agentId: "agent-test" } });
    await db.agentPaymentLink.deleteMany({ where: { agentId: "agent-test" } });
    await db.$disconnect();
  });

  it("only a buyer who has the item can review it, once; it counts only after moderation", async () => {
    const input = { rating: 4, title: "Solid machine", body: "Fast enough for school work and the battery is honest." };
    const early = await submitReview(customerId, { customerId }, itemId, input);
    expect(early).toMatchObject({ ok: false });

    await db.orderEvent.create({ data: { orderId, state: "COLLECTED", note: "Collected", occurredAt: new Date() } });
    expect(await submitReview(customerId, { customerId }, itemId, input)).toEqual({ ok: true });
    expect(await submitReview(customerId, { customerId }, itemId, input)).toMatchObject({ ok: false });

    const review = await db.review.findFirstOrThrow({ where: { customerId } });
    expect(review.displayName).toBe("Amina O.");
    expect(review.status).toBe("PENDING");
    const before = (await getProducts()).find((p) => p.name === renewedName)!;
    // Pending reviews don't count: no rating unless other published reviews exist for the model.
    const keyCountBefore = await db.review.count({ where: { reviewKey: review.reviewKey, status: "PUBLISHED" } });
    expect(before.rating?.count ?? 0).toBe(keyCountBefore);

    await moderateReview(review.id, "publish");
    const after = (await getProducts()).find((p) => p.name === renewedName)!;
    expect(after.rating?.count).toBe(keyCountBefore + 1);
  });

  it("Sell stays locked until the required courses are passed, and quiz answers are checked", async () => {
    expect((await sellUnlocked("agent-test")).ok).toBe(false);
    const handling = COURSES.find((c) => c.id === "handling-orders")!;
    const wrong = await submitQuiz("agent-test", handling.id, handling.quiz.map(() => 99));
    expect(wrong).toMatchObject({ ok: false, wrong: [0, 1, 2] });
    for (const c of COURSES.filter((x) => x.required)) expect(await submitQuiz("agent-test", c.id, c.quiz.map((q) => q.answer))).toEqual({ ok: true });
    expect((await sellUnlocked("agent-test")).ok).toBe(true);
  });

  it("agents can't send a payment link to their own number (§9 self-dealing)", async () => {
    const sample = (await getAgentByPhone("+254700000901"))!;
    const agent = { ...sample, agentId: "agent-test" };
    const product = (await getProducts()).find((p) => p.mode === "new_stocked" && p.stock.some((s) => s.quantity > 0))!;
    const own = await sendPaymentLink(agent, "+254700000901", "0700 000 901", [{ productId: product.id, quantity: 1 }]);
    expect(own).toMatchObject({ ok: false });
    const sent = await sendPaymentLink(agent, "+254700000901", "0712 000 111", [{ productId: product.id, quantity: 1 }]);
    expect(sent).toMatchObject({ ok: true, commission: commissionOn(sent.ok ? sent.total : 0) });
  });
});
