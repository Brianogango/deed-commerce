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
