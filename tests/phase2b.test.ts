import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { getAgentByPhone, handOver, lockState, parseParcelCode } from "@/lib/agents";
import { db } from "@/lib/db";
import { isOpenNow, opensLate, opensSunday, todayLine } from "@/lib/hours";
import { AUTO_APPROVE_LIMIT, needsFinanceApproval, resolutionsFor, returnEligibility } from "@/lib/return-rules";
import { addMonths, warrantyFor } from "@/lib/warranty";

const day = 86_400_000;

describe("returns by condition (§8)", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const renewed = { sellingMode: "DEED_RENEWED", isSoftware: false };
  const fresh = { sellingMode: "NEW_STOCKED", isSoftware: false };
  it("nothing can be returned before the customer has it", () => {
    expect(returnEligibility(renewed, null, now).eligible).toBe(false);
  });
  it("renewed: 30 days, any reason", () => {
    const e = returnEligibility(renewed, new Date(now.getTime() - 29 * day), now);
    expect(e.eligible).toBe(true);
    expect(e.reasons).toEqual(["damaged", "defective", "unwanted"]);
  });
  it("after 30 days, faults go to the warranty", () => {
    const e = returnEligibility(renewed, new Date(now.getTime() - 31 * day), now);
    expect(e).toMatchObject({ eligible: false, warrantyRoute: true });
  });
  it("new items keep 7 days", () => {
    expect(returnEligibility(fresh, new Date(now.getTime() - 8 * day), now)).toMatchObject({ eligible: false, why: "The 7-day return window has passed. Faults are covered by the warranty instead." });
  });
  it("licences: unused and unactivated only", () => {
    expect(returnEligibility({ sellingMode: "NEW_STOCKED", isSoftware: true }, new Date(now.getTime() - day), now).reasons).toEqual(["unwanted"]);
  });
  it("vendor-sourced: at least faulty or not as described", () => {
    expect(returnEligibility({ sellingMode: "NEW_VENDOR", isSoftware: false }, new Date(now.getTime() - day), now).reasons).toEqual(["damaged", "defective"]);
  });
  it("a new item that arrived faulty is swapped from stock first", () => {
    expect(resolutionsFor(fresh, "defective")[0]).toBe("replace");
    expect(resolutionsFor(fresh, "unwanted")[0]).toBe("refund");
  });
  it("refunds above KES 10,000 need Finance (§6)", () => {
    expect(needsFinanceApproval(AUTO_APPROVE_LIMIT)).toBe(false);
    expect(needsFinanceApproval(AUTO_APPROVE_LIMIT + 1)).toBe(true);
  });
});

describe("warranty starts on collection (§8)", () => {
  it("is pending until handed over", () => {
    expect(warrantyFor({ warrantyMonths: 6, warrantyProvider: "deed", sellingMode: "DEED_RENEWED" }, null).status).toBe("pending");
  });
  it("runs from the collection date", () => {
    const w = warrantyFor({ warrantyMonths: 6, warrantyProvider: "deed", sellingMode: "DEED_RENEWED" }, new Date("2026-11-29T10:00:00Z"), new Date("2026-12-29T10:00:00Z"));
    expect(w.status).toBe("active");
    expect(w.endsAt!.toISOString().slice(0, 10)).toBe("2027-05-29");
    expect(w.cover).toBe("Deed renewed · 6 months");
  });
  it("adds calendar months without overflowing", () => {
    expect(addMonths(new Date(2027, 0, 31), 1).getDate()).toBe(28);
  });
});

describe("collection point hours", () => {
  const hours = [{ days: "Mon–Sat", hours: "08:00–20:00" }, { days: "Sun", hours: "Closed" }];
  it("knows when a point is open (Nairobi time)", () => {
    expect(isOpenNow(hours, new Date("2026-12-01T08:00:00Z"))).toBe(true); // Tue 11:00
    expect(isOpenNow(hours, new Date("2026-12-01T18:30:00Z"))).toBe(false); // Tue 21:30
    expect(isOpenNow(hours, new Date("2026-12-06T08:00:00Z"))).toBe(false); // Sunday
  });
  it("filters late and Sunday openings", () => {
    expect(opensLate(hours)).toBe(true);
    expect(opensSunday(hours)).toBe(false);
    expect(todayLine(hours, new Date("2026-12-01T08:00:00Z"))).toBe("Open today 08:00–20:00");
  });
});

describe("agent hand-over (§9)", () => {
  it("reads parcel labels and typed numbers", () => {
    expect(parseParcelCode("DEED-ORDER:DC-10482")).toBe("DC-10482");
    expect(parseParcelCode("dc10482")).toBe("DC-10482");
    expect(parseParcelCode("hello")).toBeNull();
  });

  let orderId = "";
  let customerId = "";
  beforeAll(async () => {
    delete process.env.ERP_BASE_URL;
    const c = await db.customer.create({ data: { phone: `+2547${Date.now().toString().slice(-8)}`, firstName: "Test" } });
    customerId = c.id;
    const o = await db.order.create({
      data: {
        number: `DC-T${Date.now().toString().slice(-6)}`,
        customerId,
        state: "READY_TO_COLLECT",
        fulfilment: "COLLECT",
        collectionPointId: "loc-xpress-a",
        contactName: "Test Person",
        contactPhone: c.phone!,
        subtotal: 1000,
        total: 1000,
        idempotencyKey: `t-${Date.now()}`,
        erpSaleOrderId: `so_test_${Date.now()}`,
        paidAt: new Date(),
        collectionCode: "4829",
      },
    });
    orderId = o.id;
  });
  afterAll(async () => {
    await db.handoverAttempt.deleteMany({ where: { orderId } });
    await db.order.delete({ where: { id: orderId } });
    await db.customer.delete({ where: { id: customerId } });
    await db.$disconnect();
  });

  it("locks after 5 wrong codes and logs every attempt; the right code can't get through a lock", async () => {
    const agent = (await getAgentByPhone("+254700000901"))!;
    expect(agent).not.toBeNull();
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await handOver(agent, "+254700000901", order.number, "0000"));
    expect(results.slice(0, 4).map((r) => (!r.ok && r.reason === "wrong" ? r.triesLeft : null))).toEqual([4, 3, 2, 1]);
    expect(results[4]).toMatchObject({ ok: false, reason: "locked" });
    expect((await lockState(orderId)).locked).toBe(true);
    expect(await handOver(agent, "+254700000901", order.number, "4829")).toMatchObject({ ok: false, reason: "locked" });
    expect(await db.handoverAttempt.count({ where: { orderId } })).toBe(5);
  });

  it("only paid orders at the agent's own point can be released", async () => {
    const agent = (await getAgentByPhone("+254700000901"))!;
    await db.order.update({ where: { id: orderId }, data: { collectionPointId: "loc-shop" } });
    const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(await handOver(agent, "+254700000901", order.number, "4829")).toMatchObject({ ok: false, reason: "not_here" });
  });
});
