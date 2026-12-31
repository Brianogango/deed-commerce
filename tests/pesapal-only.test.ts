import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mpesaPromptsOn } from "@/lib/erp/commerce";
import { dict } from "@/lib/i18n";

beforeEach(() => {
  process.env.ERP_BASE_URL = "https://erp.example";
  process.env.MPESA_PROMPTS = "off";
});
afterEach(() => {
  delete process.env.ERP_BASE_URL;
  delete process.env.MPESA_PROMPTS;
});

describe("paying on Pesapal's page only (MPESA_PROMPTS=off)", () => {
  it("offers no prompt and promises none", () => {
    expect(mpesaPromptsOn()).toBe(false);
    for (const lang of ["en", "sw"] as const) {
      const t = dict(lang);
      for (const words of [t.buy.buyMpesa, t.config.buyMpesa, t.checkout.card, t.checkout.payByCard, t.payment.cardAgain, t.payment.finishingCard]) expect(words).not.toMatch(/m-pesa|card|kadi/i);
      expect(t.auth.checkoutSub).not.toMatch(/m-pesa/i);
      expect(t.checkout.payCard).toContain("{amount}");
      expect(t.checkout.cardHint).toContain("M-Pesa");
    }
  });
  it("leaves the usual words and the prompt alone otherwise", () => {
    delete process.env.MPESA_PROMPTS;
    expect(mpesaPromptsOn()).toBe(true);
    expect(dict("en").buy.buyMpesa).toBe("Buy with M-Pesa");
    process.env.MPESA_PROMPTS = "off";
    delete process.env.ERP_BASE_URL;
    expect(mpesaPromptsOn()).toBe(true);
    expect(dict("en").checkout.card).toBe("Card");
  });
});
