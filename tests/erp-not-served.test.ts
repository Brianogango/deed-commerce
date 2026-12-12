import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { KraPinRefusedError, NotServedError, createRfq, getInvoices, getQuotations, notServedYet, registerCompany } from "@/lib/erp/business";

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
    await expect(createRfq("c1", { text: "10 laptops" })).rejects.toBeInstanceOf(NotServedError);
  });

  it("still fails loudly on other errors", async () => {
    global.fetch = vi.fn(async () => new Response("boom", { status: 500 })) as typeof fetch;
    await expect(getInvoices("c1")).rejects.toThrow(/500/);
  });
});

describe("talking to the ERP", () => {
  const realFetch = global.fetch;
  afterAll(() => {
    global.fetch = realFetch;
    delete process.env.ERP_BASE_URL;
  });

  it("tries a read once more after a gateway hiccup", async () => {
    process.env.ERP_BASE_URL = "https://test-erp.example";
    const replies = [new Response("bad gateway", { status: 502 }), new Response(JSON.stringify({ data: [] }), { status: 200 })];
    const f = vi.fn(async () => replies.shift()!);
    global.fetch = f as unknown as typeof fetch;
    await expect(getQuotations("c2")).resolves.toEqual([]);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("sends the contact, delivery address and needed-by date with a quotation request", async () => {
    process.env.ERP_BASE_URL = "https://test-erp.example";
    const f = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ number: "SQ/2027/0001", forText: "Toner", validTo: "2027-02-01", total: null, status: "rfq", portalPath: "" }), { status: 201 }));
    global.fetch = f as unknown as typeof fetch;
    await createRfq("c2", { text: "Toner for 3 printers", contactName: "Jane", contactPhone: "+254700000000", deliverTo: "Upper Hill", neededBy: "2027-01-20" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(f.mock.calls[0]![1].body))).toEqual({ text: "Toner for 3 printers", contactName: "Jane", contactPhone: "+254700000000", deliverTo: "Upper Hill", neededBy: "2027-01-20" });
  });

  it("tells the applicant when KRA doesn't know the PIN", async () => {
    process.env.ERP_BASE_URL = "https://test-erp.example";
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: "kra_pin_not_found" }), { status: 422 })) as unknown as typeof fetch;
    await expect(registerCompany({ name: "Ghost Ltd", kraPin: "P000000000X", contactName: "G", contactEmail: "g@ghost.example", contactPhone: "+254700000001" })).rejects.toBeInstanceOf(KraPinRefusedError);
  });
});
