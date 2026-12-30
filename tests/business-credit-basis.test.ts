import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { orderPlacedMessage } from "@/lib/business/approval-message";
import { creditFor, creditHasLimit, creditHasPeriod, paysUpfront } from "@/lib/erp/business";

describe("what a company's credit is held to", () => {
  const c = (o: Partial<Parameters<typeof creditFor>[0]>) => ({ creditBasis: "both" as const, creditLimit: 50_000, creditUsed: 0, overdue: 0, ...o });

  it("pays upfront only without credit, and credit by period has no limit", () => {
    expect(paysUpfront({ creditLimit: 0 })).toBe(true);
    expect(paysUpfront({ creditLimit: 50_000 })).toBe(false);
    expect(paysUpfront({ creditLimit: 0, hasCredit: true })).toBe(false);
    expect(paysUpfront({ creditLimit: 50_000, hasCredit: false })).toBe(true);
    expect([creditHasLimit({}), creditHasPeriod({})]).toEqual([true, true]);
    expect([creditHasLimit({ creditBasis: "amount" }), creditHasPeriod({ creditBasis: "amount" })]).toEqual([true, false]);
    expect([creditHasLimit({ creditBasis: "period" }), creditHasPeriod({ creditBasis: "period" })]).toEqual([false, true]);
  });

  it("by both: waits when over the limit, or when an invoice is overdue", () => {
    expect(creditFor(c({ creditUsed: 45_000 }), 5_000)).toEqual({ within: true, available: 5_000, shortfall: 0, hold: null });
    expect(creditFor(c({ creditUsed: 45_000 }), 7_000)).toMatchObject({ within: false, shortfall: 2_000, hold: "over_limit" });
    expect(creditFor(c({ overdue: 500 }), 1_000)).toMatchObject({ within: false, shortfall: 0, hold: "overdue" });
  });

  it("by limit only: an overdue invoice does not make it wait", () => {
    expect(creditFor(c({ creditBasis: "amount", overdue: 500 }), 1_000)).toMatchObject({ within: true, hold: null });
    expect(creditFor(c({ creditBasis: "amount", creditUsed: 49_500 }), 1_000)).toMatchObject({ within: false, hold: "over_limit" });
  });

  it("by period only: no limit, and it waits only for an overdue invoice", () => {
    expect(creditFor(c({ creditBasis: "period", creditLimit: 0, creditUsed: 1_400_000 }), 600_000)).toEqual({ within: true, available: null, shortfall: 0, hold: null });
    expect(creditFor(c({ creditBasis: "period", creditLimit: 0, overdue: 1 }), 1_000)).toMatchObject({ within: false, shortfall: 0, hold: "overdue" });
  });
});

describe("why a credit order waits for Deed", () => {
  const held = { requestNumber: "PR-1", orderNumber: "DC-2", paymentMethod: "company_credit", order: { status: "awaiting_credit_approval" as const, total: 1_000 } };

  it("names the overdue invoice when credit is by period only", () => {
    const text = orderPlacedMessage({ ...held, company: { creditBasis: "period", creditLimit: 0, creditUsed: 900_000, overdue: 300_000 } });
    expect(text).toContain("past its due date");
    expect(text).not.toContain("credit left");
  });

  it("names the overdue invoice when the order fits the limit", () => {
    expect(orderPlacedMessage({ ...held, company: { creditLimit: 50_000, creditUsed: 500, overdue: 500 } })).toContain("past its due date");
  });

  it("names the limit when the order does not fit, and when credit is by limit only", () => {
    expect(orderPlacedMessage({ ...held, company: { creditLimit: 50_000, creditUsed: 49_500, overdue: 0 } })).toContain("over the credit left");
    expect(orderPlacedMessage({ ...held, company: { creditBasis: "amount", creditLimit: 50_000, creditUsed: 49_500, overdue: 500 } })).toContain("over the credit left");
  });

  it("says nothing about a limit for an order that went through on period credit", () => {
    const text = orderPlacedMessage({ ...held, order: { status: "preparing", total: 1_000 }, company: { creditBasis: "period", creditLimit: 0, creditUsed: 900_000, overdue: 0 } });
    expect(text).toBe("PR-1 approved. Order DC-2 sent to Deed on your company credit.");
  });
});
