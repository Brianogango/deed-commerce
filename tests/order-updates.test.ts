import { describe, expect, it } from "vitest";

import { orderUpdateHref, orderUpdateText, returnUpdateText, unseenCount } from "@/lib/order-updates";

describe("order updates", () => {
  it("says what happened, with the order number", () => {
    expect(orderUpdateText("PAID", "DC-61177", "en")).toBe("Payment received for order DC-61177. We're getting it ready.");
    expect(orderUpdateText("READY_TO_COLLECT", "DC-61177", "en")).toBe("Order DC-61177 is ready to collect. Bring your collection code.");
    expect(orderUpdateText("OUT_FOR_DELIVERY", "DC-1", "en")).toBe("Order DC-1 is on its way to you.");
    expect(orderUpdateText("COLLECTED", "DC-1", "sw")).toBe("Oda DC-1 imechukuliwa. Ifurahie.");
  });

  it("stays quiet about states that tell the customer nothing new", () => {
    // Their own action, or bookkeeping.
    for (const state of ["RETURN_REQUESTED", "COMPLETED", "CLOSED", "AWAITING_TRANSFER", "SOMETHING_NEW"]) {
      expect(orderUpdateText(state, "DC-1", "en")).toBeNull();
      expect(orderUpdateText(state, "DC-1", "sw")).toBeNull();
    }
  });

  it("has the same updates in both languages", () => {
    for (const state of ["AWAITING_PAYMENT", "UNAVAILABLE", "PAYMENT_EXPIRED", "PAID", "PAID_NEEDS_RESOLUTION", "ORDERED_FROM_VENDOR", "PREPARING", "PARTLY_SHIPPED", "READY_TO_COLLECT", "UNCOLLECTED", "OUT_FOR_DELIVERY", "DELIVERY_FAILED", "COLLECTED", "DELIVERED", "CANCELLED", "REFUNDED", "PARTLY_REFUNDED"]) {
      expect(orderUpdateText(state, "DC-1", "en"), state).toBeTruthy();
      expect(orderUpdateText(state, "DC-1", "sw"), state).toBeTruthy();
    }
  });

  it("opens the order, or its pay page when it is waiting to be paid", () => {
    expect(orderUpdateHref("READY_TO_COLLECT", "DC-61177")).toBe("/orders/DC-61177");
    expect(orderUpdateHref("AWAITING_PAYMENT", "DC-61177")).toBe("/orders/DC-61177/pay");
  });
});

describe("return updates", () => {
  it("covers the decisions and the refund, not the request itself", () => {
    expect(returnUpdateText("APPROVED", "R-2291", "en")).toBe("Your return R-2291 was approved.");
    expect(returnUpdateText("REFUNDED", "R-2291", "en")).toBe("The refund for return R-2291 has been sent.");
    expect(returnUpdateText("REQUESTED", "R-2291", "en")).toBeNull();
    expect(returnUpdateText("DECLINED", "R-2291", "sw")).toContain("R-2291");
  });
});

describe("unseenCount", () => {
  it("counts what arrived after the customer last looked", () => {
    const items = [{ at: "2026-12-29T14:00:00.000Z" }, { at: "2026-12-29T12:00:00.000Z" }, { at: "2026-12-28T09:00:00.000Z" }];
    expect(unseenCount(items, new Date("2026-12-29T13:00:00.000Z").getTime())).toBe(1);
    expect(unseenCount(items, 0)).toBe(3);
    expect(unseenCount(items, Date.parse("2026-12-30T00:00:00.000Z"))).toBe(0);
  });
});
