import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { collectCutoff, storeHolidays } from "@/lib/hours";
import { HELP } from "@/lib/i18n/help";
import { dict } from "@/lib/i18n";
import { texts } from "@/lib/i18n/texts";
import { needsFinanceApproval, returnEligibility } from "@/lib/return-rules";
import { daysFor, DEFAULT_RULES, fillRules, parseShopRules, setShopRules, withRules } from "@/lib/shop-rules";

const erp = { rules: { renewedReturnDays: 14, newReturnDays: 5, exchangeDays: 10, financeOver: 25_000, minTopUp: 1_000, collectCutoffMins: 90, closedDays: ["2027-03-26", "bad"], past: [{ until: "2027-02-01T00:00:00Z", renewedReturnDays: 30, newReturnDays: 7, exchangeDays: 14 }] } };
afterEach(() => setShopRules(DEFAULT_RULES));

describe("the ERP's shop rules", () => {
  it("an ERP that sends none, or sends nonsense, changes nothing", () => {
    expect(parseShopRules({})).toBeNull();
    expect(parseShopRules({ rules: { renewedReturnDays: "x", financeOver: -1 } })).toEqual(DEFAULT_RULES);
  });
  it("fills the numbers in, in both languages, and again when they change", () => {
    expect(dict("en").product).toBeDefined();
    const T = texts({ en: { a: "within {renewedDays} days", f: (n: string) => `${n} from KES {minTopUp}` }, sw: { a: "ndani ya siku {renewedDays}", f: (n: string) => `${n} kuanzia KES {minTopUp}` } });
    expect(T.en.a).toBe("within 30 days");
    setShopRules(parseShopRules(erp)!);
    expect(T.en.a).toBe("within 14 days");
    expect(T.sw.f("x")).toBe("x kuanzia KES 1,000");
    expect(JSON.stringify(withRules(HELP.en.returnsRows))).toContain("14 days, any reason");
    expect(fillRules("Pay {amount}")).toBe("Pay {amount}");
  });
  it("leaves no rule unfilled on a page", () => {
    for (const lang of ["en", "sw"] as const) expect(JSON.stringify([dict(lang), withRules(HELP[lang])])).not.toMatch(/\{(renewedDays|newDays|exchangeDays|financeOver|minTopUp)\}/);
  });
  it("an order keeps the longer days it was placed under", () => {
    setShopRules(parseShopRules(erp)!);
    const before = new Date("2027-01-20T09:00:00Z"), after = new Date("2027-02-02T09:00:00Z");
    expect([daysFor("renewedReturnDays", before), daysFor("renewedReturnDays", after)]).toEqual([30, 14]);
    const renewed = { sellingMode: "DEED_RENEWED", isSoftware: false };
    // Placed before the change, handed over after it, returned on day 20.
    expect(returnEligibility(renewed, after, new Date(after.getTime() + 20 * 86_400_000), before).eligible).toBe(true);
    expect(returnEligibility(renewed, after, new Date(after.getTime() + 20 * 86_400_000), after)).toMatchObject({ eligible: false, why: expect.stringContaining("14-day") });
  });
  it("uses the ERP's refund limit, closing days and cut-off", () => {
    setShopRules(parseShopRules(erp)!);
    expect([needsFinanceApproval(25_000), needsFinanceApproval(25_001)]).toEqual([false, true]);
    expect(storeHolidays()).toEqual(["2027-03-26"]);
    expect(storeHolidays(undefined, new Date())).toEqual(["2027-03-26"]);
    expect(collectCutoff()).toBe(90);
  });
  it("nobody types a rule into the wording again", () => {
    for (const f of ["lib/orders.ts", "lib/i18n/en.ts", "lib/i18n/sw.ts", "lib/i18n/help.ts", "app/[lang]/terms/page.tsx", "lib/guides/content.tsx", "components/Landing.tsx", "app/[lang]/renewed/page.tsx"]) {
      expect(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), f).not.toMatch(/\b(30|7|14)[ -]days? (return|to return|for any|any reason)|(return|returned)[^.]{0,30}within \d+ days|laptops within \d+ days|siku (30|14)\b/);
    }
  });
});
