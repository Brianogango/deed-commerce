import { beforeAll, describe, expect, it, vi } from "vitest";

// One cookie jar for the test, so the guest cart survives between calls.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/sms", () => ({ sendSms: async () => {}, smsConfigured: () => false, devLastCode: () => undefined }));

import { addToCart, loadCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { getLocations } from "@/lib/erp/client";
import { vatOn } from "@/lib/format";
import { placeOrder } from "@/lib/orders";

beforeAll(() => {
  delete process.env.ERP_BASE_URL; // mock ERP
});

let n = 0;
async function newCustomer() {
  const phone = `+2547${String(Date.now() + n++).slice(-8)}`;
  return { phone, customer: await db.customer.create({ data: { phone, firstName: "Wanjiru" } }) };
}

describe("prices without VAT, VAT only on request (with the database)", () => {
  it("adds 16% of the items as VAT", () => {
    expect(vatOn(10_000)).toBe(1_600);
    expect(vatOn(33_749)).toBe(5_400);
  });

  it("charges the shown price when the customer doesn't ask for VAT", async () => {
    expect(await addToCart({ productId: "p-logitech-m185" })).toMatchObject({ ok: true });
    const cart = await loadCart();
    const { phone, customer } = await newCustomer();
    const locationId = (await getLocations())[0]!.id;
    const placed = await placeOrder(customer.id, { fulfilment: "collect", locationId, receipt: "personal", method: "mpesa", mpesaPhone: phone, expectedTotal: cart.total });
    expect(placed).toMatchObject({ ok: true });
    if (!placed.ok) return;
    const order = await db.order.findUniqueOrThrow({ where: { number: placed.orderNumber } });
    expect(order.vatAmount).toBe(0);
    expect(order.total).toBe(cart.total);
  });

  it("adds VAT on the items, not on delivery, when the customer asks for it", async () => {
    const cart = await loadCart();
    const vat = vatOn(cart.total);
    const { phone, customer } = await newCustomer();
    const locationId = (await getLocations())[0]!.id;
    const base = { fulfilment: "collect" as const, locationId, receipt: "personal" as const, method: "mpesa" as const, mpesaPhone: phone, addVat: true };

    // The pay button must have shown the total with VAT.
    const stale = await placeOrder(customer.id, { ...base, expectedTotal: cart.total });
    expect(stale).toMatchObject({ ok: false, newTotal: cart.total + vat });

    const placed = await placeOrder(customer.id, { ...base, expectedTotal: cart.total + vat });
    expect(placed).toMatchObject({ ok: true });
    if (!placed.ok) return;
    const order = await db.order.findUniqueOrThrow({ where: { number: placed.orderNumber } });
    expect(order.subtotal).toBe(cart.total);
    expect(order.vatAmount).toBe(vat);
    expect(order.total).toBe(cart.total + vat);
  });
});
