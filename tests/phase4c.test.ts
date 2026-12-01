import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import { availability, conditionLabel } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { formatDate, formatTimeLeft } from "@/lib/format";
import { isTranslated, localePath } from "@/lib/i18n/config";
import { en } from "@/lib/i18n/en";
import { HELP } from "@/lib/i18n/help";
import { pageMeta } from "@/lib/i18n";
import { translateErrors, translateMessage } from "@/lib/i18n/messages";
import { sw } from "@/lib/i18n/sw";

type Tree = Record<string, unknown>;
function leaves(t: unknown, path = ""): [string, unknown][] {
  if (t && typeof t === "object" && !Array.isArray(t)) return Object.entries(t as Tree).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  if (Array.isArray(t)) return t.flatMap((v, i) => leaves(v, `${path}[${i}]`));
  return [[path, t]];
}

describe("Kiswahili (Phase 4)", () => {
  it("addresses: English stays plain, Kiswahili lives under /sw", () => {
    expect(localePath("en", "/c/laptops")).toBe("/c/laptops");
    expect(localePath("sw", "/c/laptops")).toBe("/sw/c/laptops");
    expect(localePath("sw", "/")).toBe("/sw");
  });

  it("only translated pages are offered to search in Kiswahili", () => {
    for (const p of ["/", "/c/laptops", "/p/x", "/renewed/x", "/cart", "/checkout", "/help", "/help/grades", "/deals", "/brands/hp", "/lipa-pole-pole", "/trade-in", "/services", "/business", "/xpress", "/privacy"]) expect(isTranslated(p)).toBe(true);
    // The account area is translated but never indexed; the agent app and guides come next.
    for (const p of ["/account", "/guides", "/xpress/app"]) expect(isTranslated(p)).toBe(false);
    expect(pageMeta("sw", "/account").robots).toMatchObject({ index: false });
    expect(pageMeta("sw", "/c/laptops").alternates.canonical).toBe("/sw/c/laptops");
    expect(pageMeta("en", "/c/laptops").alternates.languages).toMatchObject({ "sw-KE": "/sw/c/laptops", "en-KE": "/c/laptops" });
  });

  it("every English string has a Kiswahili one, none empty, and they're actually translated", () => {
    const e = leaves(en);
    const s = new Map(leaves(sw));
    for (const [k] of e) expect(s.has(k), k).toBe(true);
    const strings = [...s.entries()].filter(([, v]) => typeof v === "string") as [string, string][];
    for (const [k, v] of strings) expect(v.trim().length, k).toBeGreaterThan(0);
    const same = strings.filter(([k, v]) => v === (new Map(e).get(k) as string)).map(([k]) => k);
    // Names and numbers stay the same (ThinkPad, Core i7, M-Pesa…); everything else should differ.
    expect(same.length / strings.length).toBeLessThan(0.1);
    // Functions produce text in both languages.
    expect(sw.cart.items(3)).toBe("Bidhaa 3");
    expect(sw.chrome.campaignOff(15, "HP")).toContain("15%");
  });

  it("help text has the same rows in both languages", () => {
    expect(HELP.sw.returnsRows.length).toBe(HELP.en.returnsRows.length);
    expect(HELP.sw.warrantyRows.length).toBe(HELP.en.warrantyRows.length);
  });

  it("server messages are translated, numbers kept, unknown ones fall back to English", () => {
    expect(translateMessage("Choose a county.", "sw")).toBe("Chagua kaunti.");
    expect(translateMessage("Choose a county.", "en")).toBe("Choose a county.");
    expect(translateMessage("The price has changed since you added this. The new total is KES 33,750. Check it and pay again.", "sw")).toContain("KES 33,750");
    expect(translateMessage("That code isn't right. 2 tries left.", "sw")).toContain("2");
    expect(translateMessage("Something new nobody translated.", "sw")).toBe("Something new nobody translated.");
    expect(translateErrors({ county: "Choose a county.", form: undefined }, "sw")).toEqual({ county: "Chagua kaunti.", form: undefined });
  });

  it("catalogue labels, dates and countdowns speak Kiswahili", async () => {
    delete process.env.ERP_BASE_URL;
    const renewed = (await getProducts()).find((p) => p.unit?.available)!;
    expect(availability(renewed, "sw").label).toBe("Ipo kwa Deed · Chukua leo");
    expect(availability(renewed).label).toBe("In stock at Deed · Collect today");
    expect(conditionLabel(renewed, "sw")).toBe("Iliyopimwa upya");
    expect(formatDate("2026-11-30T09:00:00Z", "sw")).toMatch(/Nov/);
    expect(formatTimeLeft(new Date(Date.now() + 2 * 86_400_000 + 3 * 3_600_000 + 60_000).toISOString(), Date.now(), "sw")).toBe("siku 2 saa 3");
  });
});

describe("Kiswahili, part 3b: account and offer pages", async () => {
  const { RETURN_LABEL } = await import("@/lib/return-labels");
  const { REASONS, REASONS_SW } = await import("@/lib/return-rules");
  const { TOPICS, TOPIC_LABEL_SW } = await import("@/lib/messages");
  const { todayLine } = await import("@/lib/hours");
  const { coverLabel } = await import("@/lib/warranty");

  it("labels stored in English (warranty cover, timeline notes, grades) read in Kiswahili", () => {
    expect(translateMessage(coverLabel("deed", 6, "DEED_RENEWED"), "sw")).toBe("Deed, iliyopimwa upya · miezi 6");
    expect(translateMessage(coverLabel("manufacturer", 12, "NEW_STOCKED"), "sw")).toBe("Mtengenezaji · miezi 12");
    expect(translateMessage("Collected at Westlands", "sw")).toBe("Imechukuliwa Westlands");
    expect(translateMessage("Return R-2291 requested", "sw")).toContain("R-2291");
    expect(translateMessage("Grade A", "sw")).toBe("Daraja A");
    expect(translateMessage("We'll text you when it's KES 30,000 or less.", "sw")).toContain("KES 30,000");
  });

  it("every return state, reason and message topic has a Kiswahili label", () => {
    expect(Object.keys(RETURN_LABEL.sw).sort()).toEqual(Object.keys(RETURN_LABEL.en).sort());
    expect(Object.keys(REASONS_SW).sort()).toEqual(Object.keys(REASONS).sort());
    for (const t of TOPICS) expect(TOPIC_LABEL_SW[t.id]).toBeTruthy();
  });

  it("opening hours read in Kiswahili", () => {
    const hours = [{ days: "Mon–Sun", hours: "08:00–20:00" }] as never;
    expect(todayLine(hours, new Date("2026-12-01T09:00:00+03:00"), "sw")).toMatch(/^Iko wazi leo|^Imefungwa leo/);
    expect(todayLine(hours, new Date("2026-12-01T09:00:00+03:00"))).toMatch(/^Open today|^Closed today/);
  });
});
