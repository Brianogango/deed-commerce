import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }) }));

import { MOCK_TRACK_SAMPLE, normalizeRepairNumber, parseTrackedRepair, trackRepair } from "@/lib/erp/repairs";
import { checkWarranty, daysLeft, normalizeSerial, parseWarrantyCheck } from "@/lib/erp/warranty-check";
import { isTranslated } from "@/lib/i18n/config";
import { allow } from "@/lib/rate-limit";
import { trackSteps } from "@/lib/repair-steps";

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ERP_BASE_URL;
  delete process.env.ERP_API_KEY;
});

describe("public warranty check", () => {
  it("reads serials however they are typed", () => {
    expect(normalizeSerial(" 5cg 8301 kxy ")).toBe("5CG8301KXY");
    expect(normalizeSerial("ab")).toBeNull();
    expect(normalizeSerial("5CG<b>")).toBeNull();
  });

  it("keeps only cover and dates from the ERP's reply", () => {
    const w = parseWarrantyCheck({ found: true, status: "active", productName: "HP EliteBook 840 G5", serialMasked: "••••1KXY", startDate: "2026-08-12", endDate: "2027-08-11", months: 12, customerName: "Jane Wanjiru", invoice: "INV/0042", serialNumber: "5CG8301KXY" });
    expect(w).toEqual({ status: "active", product: "HP EliteBook 840 G5", serialMasked: "••••1KXY", startDate: "2026-08-12", endDate: "2027-08-11", months: 12 });
    expect(parseWarrantyCheck({ found: false })).toBeNull();
    expect(parseWarrantyCheck({ found: true, status: "active", startDate: "soon", endDate: "2027-01-01" })).toBeNull();
    // An unmasked serial never reaches the page.
    expect(parseWarrantyCheck({ found: true, status: "expired", serialMasked: "5CG8301KXY", startDate: "2025-01-01", endDate: "2026-01-01", months: 12 })?.serialMasked).toBeUndefined();
  });

  it("counts cover to the end of the end date in Nairobi", () => {
    expect(daysLeft("2026-12-12", Date.parse("2026-12-12T08:00:00Z"))).toBe(1);
    expect(daysLeft("2026-12-11", Date.parse("2026-12-12T08:00:00Z"))).toBe(0);
  });

  it("asks the ERP's check endpoint with the store key", async () => {
    process.env.ERP_BASE_URL = "https://erp.example";
    process.env.ERP_API_KEY = "k";
    const fetch = vi.fn(async () => new Response(JSON.stringify({ found: true, status: "void", productName: "MacBook Air", startDate: "2026-10-01", endDate: "2027-03-31", months: 6 }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await checkWarranty("C02ZX1Y2LVDL")).toMatchObject({ status: "void", product: "MacBook Air" });
    expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe("https://erp.example/api/public/v1/commerce/warranties/check?serial=C02ZX1Y2LVDL");
  });

  it("answers the test-site serials", async () => {
    expect((await checkWarranty("5CG8301KXY"))?.status).toBe("active");
    expect((await checkWarranty("PF1K22XA"))?.status).toBe("expired");
    expect(await checkWarranty("NOPE1234")).toBeNull();
  });
});

describe("public repair tracking", () => {
  it("only shows a repair to the phone it was booked with", async () => {
    expect(await trackRepair(MOCK_TRACK_SAMPLE.number, MOCK_TRACK_SAMPLE.phone)).toMatchObject({ number: MOCK_TRACK_SAMPLE.number, state: "in_repair", underWarranty: false });
    expect(await trackRepair(MOCK_TRACK_SAMPLE.number, "+254799999999")).toBeNull();
    expect(await trackRepair("REP 2026 00042", MOCK_TRACK_SAMPLE.phone)).not.toBeNull();
  });

  it("sends the ERP the job number and phone in the body, never the address", async () => {
    process.env.ERP_BASE_URL = "https://erp.example";
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: "No repair" }), { status: 404 }));
    vi.stubGlobal("fetch", fetch);
    expect(await trackRepair("REP/0042", "+254712345678")).toBeNull();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://erp.example/api/public/v1/commerce/repairs/track");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ number: "REP/0042", phone: "+254712345678" });
  });

  it("whitelists the ERP's repair", () => {
    const r = parseTrackedRepair({ repairId: "r1", number: "REP/0042", device: "HP", state: "ready", updatedAt: "2026-12-04T08:00:00Z", steps: { booked: "2026-12-01T09:00:00Z", ready: "nope", technician: "Otieno" }, customerName: "Jane", underWarranty: true });
    expect(r).toEqual({ repairId: "r1", number: "REP/0042", device: "HP", serialMasked: undefined, reported: undefined, state: "ready", quote: undefined, updatedAt: "2026-12-04T08:00:00Z", steps: { booked: "2026-12-01T09:00:00.000Z" }, underWarranty: true });
    expect(normalizeRepairNumber(" rep-0042 ")).toBe("REP-0042");
    expect(normalizeRepairNumber("x")).toBeNull();
  });

  it("draws quote steps only when there was a quote, and ends early when declined", () => {
    expect(trackSteps({ state: "in_repair", steps: {} })).toEqual(["booked", "diagnosing", "in_repair", "ready", "collected"]);
    expect(trackSteps({ state: "in_repair", steps: {}, quote: 6500 })).toEqual(["booked", "diagnosing", "quote_ready", "approved", "in_repair", "ready", "collected"]);
    expect(trackSteps({ state: "declined", steps: { booked: "x", diagnosing: "x", quote_ready: "x" }, quote: 9800 })).toEqual(["booked", "diagnosing", "quote_ready", "declined"]);
  });
});

describe("limits and languages", () => {
  it("refuses once a window is full, then lets the visitor back", () => {
    const w = [{ ms: 60_000, max: 2 }];
    expect(allow("t:1", w, 0).ok).toBe(true);
    expect(allow("t:1", w, 1).ok).toBe(true);
    expect(allow("t:1", w, 2).ok).toBe(false);
    expect(allow("t:1", w, 60_001).ok).toBe(true);
  });

  it("both pages are translated", () => {
    expect(isTranslated("/warranty")).toBe(true);
    expect(isTranslated("/repairs/track")).toBe(true);
  });
});
