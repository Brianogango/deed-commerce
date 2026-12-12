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
