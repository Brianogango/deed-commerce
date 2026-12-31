import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { topUpPlan } from "@/lib/erp/plans";

const back = "https://shop.example/account/lipa-pole-pole/1";
let sent: { url: string; body: Record<string, unknown> }[] = [];
const erpAnswers = (data: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(data), { status: 201 });
  }));

beforeEach(() => {
  sent = [];
  vi.stubEnv("ERP_BASE_URL", "https://erp.example");
  vi.stubEnv("SITE_ENV", "production");
  vi.stubEnv("CARD_PROVIDER_HOSTS", "pay.pesapal.com");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Lipa Pole Pole top-ups while there are no M-Pesa prompts", () => {
  it("go to Pesapal's page and come back to the plan", async () => {
    vi.stubEnv("MPESA_PROMPTS", "off");
    erpAnswers({ paymentRef: "pay_1", checkoutUrl: "https://pay.pesapal.com/iframe/x" });
    expect(await topUpPlan("plan-1", "+254712345678", 1000, back)).toMatchObject({ checkoutUrl: "https://pay.pesapal.com/iframe/x" });
    expect(sent[0]!.body).toEqual({ phone: "+254712345678", amount: 1000, returnUrl: back });
  });
  it("never follow a page on another site", async () => {
    vi.stubEnv("MPESA_PROMPTS", "off");
    erpAnswers({ paymentRef: "pay_1", checkoutUrl: "https://pay.pesapal.com.evil.example/x" });
    await expect(topUpPlan("plan-1", "+254712345678", 1000, back)).rejects.toThrow();
  });
  it("stay a prompt once Safaricom's keys are in", async () => {
    erpAnswers({ paymentRef: "pay_1" });
    await topUpPlan("plan-1", "+254712345678", 1000, back);
    expect(sent[0]!.body).toEqual({ phone: "+254712345678", amount: 1000 });
  });
});
