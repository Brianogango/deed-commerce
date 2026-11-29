import { beforeAll, describe, expect, it, vi } from "vitest";

// next/headers is only used by functions these tests don't call.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { codesMatch, hashCode, maskPhone, newCode } from "@/lib/auth/tokens";
import { createHold, mockSetPaymentOutcome, requestMpesaPayment, createErpOrder, getPaymentStatus } from "@/lib/erp/commerce";
import { stepIndex, stepsFor } from "@/lib/order-view";
import { validateCheckout } from "@/lib/orders";

beforeAll(() => {
  delete process.env.ERP_BASE_URL; // mock ERP
});

const T480 = { productId: "r-t480-7f2", unitId: "unit-r-t480-7f2", quantity: 1, upgradeOptionIds: [] };

describe("sign-in codes (§9, §12)", () => {
  it("are six digits and stored only as a keyed hash", () => {
    const code = newCode();
    expect(code).toMatch(/^\d{6}$/);
    const h = hashCode("+254712345678", code);
    expect(h).not.toContain(code);
    expect(codesMatch(h, hashCode("+254712345678", code))).toBe(true);
    expect(codesMatch(h, hashCode("+254700000000", code))).toBe(false);
  });
  it("masks the phone when shown back", () => {
    expect(maskPhone("+254712345214")).toBe("07•• ••• 214");
  });
});

describe("stock holds (§5)", () => {
  it("never sells one renewed unit twice under concurrent holds", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 5 }, (_, i) => createHold({ customerPhone: `+25471000000${i}`, customerRef: `c${i}`, method: "mpesa", lines: [T480] })),
    );
    const held = attempts.filter((a) => "hold" in a);
    expect(held).toHaveLength(1);
    expect(attempts.filter((a) => "refusal" in a && a.refusal.reason === "unavailable")).toHaveLength(4);
  });

  it("re-prices from the catalogue, including upgrades", async () => {
    const r = await createHold({ customerPhone: "+254711111111", customerRef: "p", method: "mpesa", lines: [{ productId: "r-845g7-3a9", unitId: "unit-r-845g7-3a9", quantity: 1, upgradeOptionIds: ["mem-32"] }] });
    expect("hold" in r && r.hold.total).toBe(35000 + 6500);
  });

  it("allows at most 3 active holds per phone", async () => {
    const phone = "+254722222222";
    const lines = [{ productId: "p-kingston-16gb", quantity: 1, upgradeOptionIds: [] }];
    for (let i = 0; i < 3; i++) expect("hold" in (await createHold({ customerPhone: phone, customerRef: `x${i}`, method: "mpesa", lines }))).toBe(true);
    const fourth = await createHold({ customerPhone: phone, customerRef: "x4", method: "mpesa", lines });
    expect("refusal" in fourth && fourth.refusal.reason).toBe("hold_limit");
  });

  it("extends the hold by 5 minutes on the first resend only", async () => {
    const r = await createHold({ customerPhone: "+254733333333", customerRef: "r", method: "mpesa", lines: [{ productId: "p-dell-p2422h", quantity: 1, upgradeOptionIds: [] }] });
    if (!("hold" in r)) throw new Error("hold refused");
    const { erpOrderId } = await createErpOrder({ idempotencyKey: "k1", holdId: r.hold.holdId, storeOrderNumber: "DC-1", customer: { phone: "+254733333333", name: "T" }, fulfilment: { type: "collect", locationId: "loc-shop" }, lines: r.hold.lines, total: r.hold.total });
    const first = await requestMpesaPayment({ erpOrderId, orderNumber: "DC-1", phone: "+254733333333", amount: r.hold.total });
    const again = await requestMpesaPayment({ erpOrderId, orderNumber: "DC-1", phone: "+254733333333", amount: r.hold.total, resend: true });
    const third = await requestMpesaPayment({ erpOrderId, orderNumber: "DC-1", phone: "+254733333333", amount: r.hold.total, resend: true });
    expect(Date.parse(again.holdExpiresAt) - Date.parse(first.holdExpiresAt)).toBe(5 * 60_000);
    expect(third.holdExpiresAt).toBe(again.holdExpiresAt);
  });

  it("an order is idempotent on its hold, and only 'booked' means paid", async () => {
    const r = await createHold({ customerPhone: "+254744444444", customerRef: "i", method: "mpesa", lines: [{ productId: "p-samsung-870-1tb", quantity: 1, upgradeOptionIds: [] }] });
    if (!("hold" in r)) throw new Error("hold refused");
    const req = { idempotencyKey: "same", holdId: r.hold.holdId, storeOrderNumber: "DC-2", customer: { phone: "+254744444444", name: "T" }, fulfilment: { type: "collect" as const, locationId: "loc-shop" }, lines: r.hold.lines, total: r.hold.total };
    const a = await createErpOrder(req);
    const b = await createErpOrder(req);
    expect(a.erpOrderId).toBe(b.erpOrderId);
    const pay = await requestMpesaPayment({ erpOrderId: a.erpOrderId, orderNumber: "DC-2", phone: "+254744444444", amount: r.hold.total });
    expect((await getPaymentStatus(pay.paymentRef)).status).toBe("pending");
    mockSetPaymentOutcome(pay.paymentRef, "booked");
    const s = await getPaymentStatus(pay.paymentRef);
    expect(s.status).toBe("booked");
    expect(s.mpesaReceipt).toMatch(/^SKL4/);
  });
});

describe("checkout validation (§13)", () => {
  const base = { fulfilment: "collect" as const, locationId: "loc-shop", receipt: "personal" as const, mpesaPhone: "0712345678", expectedTotal: 1 };
  it("accepts a simple collection order", () => {
    expect(validateCheckout(base)).toEqual({});
  });
  it("needs a full Nairobi address for delivery", () => {
    const e = validateCheckout({ ...base, fulfilment: "delivery", locationId: undefined, address: { recipient: "", phone: "12", county: "Nairobi", town: "", street: "" } });
    expect(Object.keys(e).sort()).toEqual(["phone", "recipient", "street", "town"]);
  });
  it("checks the KRA PIN for a business invoice", () => {
    expect(validateCheckout({ ...base, receipt: "business", companyName: "Acme", kraPin: "P051234567X" })).toEqual({});
    expect(validateCheckout({ ...base, receipt: "business", companyName: "Acme", kraPin: "12345" }).kraPin).toBeDefined();
  });
  it("needs a real M-Pesa number", () => {
    expect(validateCheckout({ ...base, mpesaPhone: "0212345678" }).mpesaPhone).toBeDefined();
  });
});

describe("tracking route (A2.7)", () => {
  it("collect orders end at Collected, deliveries at Delivered", () => {
    const c = stepsFor("COLLECT", "Sample shop");
    expect(c.map((s) => s.key)).toEqual(["paid", "prep", "ready", "done"]);
    expect(stepIndex(c, "READY_TO_COLLECT")).toBe(2);
    expect(stepsFor("DELIVERY", "x")[3]!.title).toBe("Delivered");
  });
});
