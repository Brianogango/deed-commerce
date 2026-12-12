import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { NotServedError, createRfq, getInvoices, getQuotations, notServedYet } from "@/lib/erp/business";

/** The test ERP grows the business endpoints one at a time; until then it answers 404. */
describe("business portal against an ERP that doesn't serve the endpoint yet", () => {
  const realFetch = global.fetch;
  beforeAll(() => {
    process.env.ERP_BASE_URL = "https://test-erp.example";
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: "Not found" }), { status: 404 })) as typeof fetch;
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterAll(() => {
    global.fetch = realFetch;
    delete process.env.ERP_BASE_URL;
  });

  it("shows empty lists instead of crashing the dashboard", async () => {
    await expect(getInvoices("c1")).resolves.toEqual([]);
    await expect(getQuotations("c1")).resolves.toEqual([]);
    expect(notServedYet("invoices")).toBe(true);
  });

  it("tells a write apart from a real failure", async () => {
    await expect(createRfq("c1", "10 laptops")).rejects.toBeInstanceOf(NotServedError);
  });

  it("still fails loudly on other errors", async () => {
    global.fetch = vi.fn(async () => new Response("boom", { status: 500 })) as typeof fetch;
    await expect(getInvoices("c1")).rejects.toThrow(/500/);
  });
});
