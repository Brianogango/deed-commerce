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
import { placeOrder } from "@/lib/orders";

beforeAll(() => {
  delete process.env.ERP_BASE_URL; // mock ERP: Deed Care+ comes back as its own hold line, as from the ERP
});

describe("buying a renewed laptop with Deed Care+ (with the database)", () => {
  it("sends the plan to the ERP and keeps its price and months on the laptop's order line", async () => {
    const r = await addToCart({ productId: "r-7490-2lm", upgradeOptionIds: ["care-plus"] });
    expect(r).toMatchObject({ ok: true });
    const cart = await loadCart();
    const line = cart.lines.find((l) => l.product.id === "r-7490-2lm")!;
    expect(line.care).toMatchObject({ id: "care-plus", label: "Plus", months: 30 });

    const phone = `+2547${String(Date.now()).slice(-8)}`;
    const customer = await db.customer.create({ data: { phone, firstName: "Achieng" } });
    const locationId = (await getLocations())[0]!.id;
    const placed = await placeOrder(customer.id, { fulfilment: "collect", locationId, receipt: "personal", method: "mpesa", mpesaPhone: phone, expectedTotal: cart.total });
    expect(placed).toMatchObject({ ok: true });
    if (!placed.ok) return;

    const order = await db.order.findUniqueOrThrow({ where: { number: placed.orderNumber }, include: { items: true } });
    expect(order.total).toBe(cart.total);
    const item = order.items[0]!;
    expect(item.lineTotal).toBe(line.lineTotal);
    expect(item.warrantyMonths).toBe(30);
    expect(order.items.reduce((n, i) => n + i.lineTotal, 0)).toBe(order.subtotal);
  });
});
