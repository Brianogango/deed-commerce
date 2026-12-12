import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { bookBulkRepair, getCompanyRepairs } from "@/lib/erp/business";

describe("business repairs", () => {
  it("a collection request shows on Repairs until the workshop books the devices in (test site)", async () => {
    delete process.env.ERP_BASE_URL;
    const { repairRef } = await bookBulkRepair("co_repairs", ["w1", "w2"], "Won't charge", { name: "Amina", phone: "+254712345678" });
    const r = await getCompanyRepairs("co_repairs");
    expect(r.requests[0]).toMatchObject({ number: repairRef, subject: "Bulk repair: 2 devices", state: "open" });
    expect(r.jobs.some((j) => j.state === "quote_ready")).toBe(true);
  });

  describe("against the ERP", () => {
    const realFetch = global.fetch;
    beforeAll(() => {
      process.env.ERP_BASE_URL = "https://test-erp.example";
    });
    afterAll(() => {
      global.fetch = realFetch;
      delete process.env.ERP_BASE_URL;
    });

    it("reads jobs and requests, and drops jobs it can't read", async () => {
      global.fetch = vi.fn(async () =>
        Response.json({ jobs: [{ repairId: "a", number: "REP-1", device: "T14", state: "in_repair", updatedAt: "2026-12-01T00:00:00Z" }, { number: "REP-2", state: "exploded" }], requests: [{ number: "T-1", subject: "Bulk repair: 1 device", state: "open", at: "2026-12-01T00:00:00Z" }] }),
      ) as typeof fetch;
      const r = await getCompanyRepairs("c1");
      expect(r.jobs.map((j) => j.number)).toEqual(["REP-1"]);
      expect(r.requests).toHaveLength(1);
    });

    it("shows nothing (not an error) when the ERP only takes bookings", async () => {
      global.fetch = vi.fn(async () => new Response("{}", { status: 405 })) as typeof fetch;
      await expect(getCompanyRepairs("c1")).resolves.toEqual({ jobs: [], requests: [] });
    });
  });
});
