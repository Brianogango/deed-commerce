import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { cardSwitchedOn } from "@/lib/erp/commerce";
import { financingFor, financingSwitchedOn } from "@/lib/erp/financing";

const basket = { lines: [{ productId: "p-hp-250-g9", quantity: 1 }], total: 52_000 };

beforeAll(() => {
  delete process.env.ERP_BASE_URL;
});
afterEach(() => {
  delete process.env.FINANCING_PARTNER_HOSTS;
  delete process.env.CARD_PROVIDER_HOSTS;
  delete process.env.ERP_BASE_URL;
});

describe("payment choices on the cart and checkout", () => {
  it("financing stays 'coming soon' until a partner's site is listed", async () => {
    expect(financingSwitchedOn()).toBe(false);
    expect(await financingFor(basket)).toBeUndefined();
    process.env.FINANCING_PARTNER_HOSTS = "apply.partner-a.example";
    expect(financingSwitchedOn()).toBe(true);
    expect((await financingFor(basket))?.partnerName).toBe("Partner A");
  });

  it("card is on with the sample catalogue's stand-in page, and on the real ERP only once a provider is set", () => {
    expect(cardSwitchedOn()).toBe(true);
    process.env.ERP_BASE_URL = "https://erp.example";
    expect(cardSwitchedOn()).toBe(false);
    process.env.CARD_PROVIDER_HOSTS = "pay.provider.example";
    expect(cardSwitchedOn()).toBe(true);
  });
});

describe("checkout details", async () => {
  const { validateCheckout } = await import("@/lib/orders");
  const base = { fulfilment: "collect" as const, locationId: "loc-xpress-a", receipt: "personal" as const, mpesaPhone: "0712345678", expectedTotal: 1 };

  it("needs a name for the receipt when one is given", () => {
    expect(validateCheckout({ ...base, contactName: " " }).contactName).toBeTruthy();
    expect(validateCheckout({ ...base, contactName: "Wanjiku Kamau" })).toEqual({});
  });

  it("someone else collecting needs the name on their ID and a Kenyan phone", () => {
    expect(validateCheckout({ ...base, collector: { name: "", phone: "123" } })).toMatchObject({ collectorName: expect.any(String), collectorPhone: expect.any(String) });
    expect(validateCheckout({ ...base, collector: { name: "Otieno Ouma", phone: "0722 000 111" } })).toEqual({});
  });
});

describe("guest checkout", async () => {
  const { db } = await import("@/lib/db");
  const { guestCustomer, guestOrderKey, orderAccess } = await import("@/lib/guest-checkout");
  const phone = `07${String(Date.now()).slice(-8)}`;

  it("finds or creates the customer by phone, never changing an existing one", async () => {
    const a = await guestCustomer(phone, "Wanjiku Kamau");
    expect(a?.firstName).toBe("Wanjiku");
    const b = await guestCustomer(phone, "Someone Else");
    expect(b?.id).toBe(a?.id);
    expect(b?.firstName).toBe("Wanjiku");
    expect(await guestCustomer("123", "X")).toBeNull();
  });

  it("opens a guest order only with its own key, and never a signed-in customer's order", async () => {
    const c = (await guestCustomer(phone, "Wanjiku Kamau"))!;
    const mk = (n: string, guestCheckout: boolean) =>
      db.order.create({ data: { number: n, customerId: c.id, fulfilment: "COLLECT", contactName: "W", contactPhone: c.phone!, subtotal: 1, total: 1, idempotencyKey: `${n}-k`, guestCheckout } });
    const n1 = `DC-T${String(Date.now()).slice(-6)}`;
    const g = await mk(n1, true);
    const s = await mk(`${n1}S`, false);
    expect(await orderAccess(g.number, guestOrderKey(g.id))).toEqual({ customerId: c.id, guest: true });
    expect(await orderAccess(g.number, guestOrderKey(s.id))).toBeNull();
    expect(await orderAccess(g.number, null)).toBeNull();
    expect(await orderAccess(s.number, guestOrderKey(s.id))).toBeNull();
  });
});

describe("delivery by area", () => {
  it("charges the chosen area's fee, and asks for an area when the ERP has rates", async () => {
    const { deliveryChoice } = await import("@/lib/orders");
    expect(await deliveryChoice(undefined)).toEqual({ error: "Choose your delivery area." });
    expect(await deliveryChoice("rider-kilimani")).toEqual({ fee: 250, rateId: "rider-kilimani", place: "Kilimani" });
    expect(await deliveryChoice("courier-kikuyu")).toMatchObject({ fee: 400 });
    expect(await deliveryChoice("rider-nowhere")).toMatchObject({ error: expect.stringMatching(/no longer deliver/) });
  });

  it("reads the ERP's rates, dropping bad entries, and searches by place or region", async () => {
    const { matchesRate, parseDeliveryRates } = await import("@/lib/erp/delivery-rates");
    const rates = parseDeliveryRates([{ id: "rider-cbd", place: "CBD", price: 100, eta: "Same day", service: "rider", region: "Nairobi" }, { id: "BAD", place: "x", price: 1 }, { id: "courier-nyali", place: "Nyali", price: -1 }]);
    expect(rates.map((r) => r.id)).toEqual(["rider-cbd"]);
    expect(rates[0]!.serviceLabel).toBe("Deed rider");
    expect(matchesRate({ place: "Nyali", region: "Coast" }, "coast")).toBe(true);
  });
});
