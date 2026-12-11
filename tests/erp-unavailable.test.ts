import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { erpReads, getCompany, getDevices } from "@/lib/erp/business";

/** The ERP timing out (or down) leaves the dashboard's ERP figures out instead of an error page. */
describe("business portal when the ERP is slow or down", () => {
  const realFetch = global.fetch;
  beforeAll(() => {
    process.env.ERP_BASE_URL = "https://test-erp.example";
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterAll(() => {
    global.fetch = realFetch;
    delete process.env.ERP_BASE_URL;
  });

  it("gives the fallback and records what was missed on a timeout", async () => {
    global.fetch = vi.fn(async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    }) as typeof fetch;
    const erp = erpReads();
    await expect(erp.read("company", getCompany("c1"), null)).resolves.toBeNull();
    await expect(erp.read("devices", getDevices("c1"), [])).resolves.toEqual([]);
    expect(erp.failed).toEqual(["company", "devices"]);
  });

  it("does the same on a 5xx", async () => {
    global.fetch = vi.fn(async () => new Response("bad gateway", { status: 502 })) as typeof fetch;
    const erp = erpReads();
    await expect(erp.read("company", getCompany("c1"), null)).resolves.toBeNull();
    expect(erp.failed).toEqual(["company"]);
  });

  it("still throws when the ERP answers that the company is unknown", async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: "Unknown company" }), { status: 404 })) as typeof fetch;
    const erp = erpReads();
    await expect(erp.read("company", getCompany("c1"), null)).rejects.toThrow(/404/);
  });
});
