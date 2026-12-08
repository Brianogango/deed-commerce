import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
const sms = vi.hoisted(() => ({ sent: [] as string[] }));
vi.mock("@/lib/sms", () => ({ sendSms: async (to: string) => void sms.sent.push(to), smsConfigured: () => true }));
const store = vi.hoisted(() => ({ orders: new Map<string, { id: string; state: string; erpSaleOrderId: string | null }>() }));
vi.mock("@/lib/db", () => ({ db: { order: { findUnique: async ({ where }: { where: { id: string } }) => store.orders.get(where.id) ?? null } } }));

import { agentEarnings, sendPaymentLink } from "@/lib/agent-app";
import { getAgentByPhone, handOver, listParcels, reissueCollectionCode, scanParcel } from "@/lib/agents";

/**
 * Deed Xpress agents on a live site: replies in the shape the Deed ERP's code
 * sends them today (deed-erp: app/api/public/v1/commerce/agents*, parcels/scan,
 * orders/[id]/handover, orders/[id]/collection-code; lib/commerce/agents.server.ts).
 */
const BASE = "https://test-erp.example";
const AGENT = "8b9377bb-d3d5-459a-b468-cefc9c21db93";
const NEW_AGENT = "07684c7a-9849-4d44-a88b-46aaf932ca0a";
const POINT = "xp-a77e9ffd-778d-4678-8df3-a348d2d81012";
const ORDER_READY = "5b0e2c1a-1111-4aaa-8bbb-000000000001";
const ORDER_COMING = "5b0e2c1a-1111-4aaa-8bbb-000000000002";
const PHONE = "+254711000111";

const agent = { agentId: AGENT, name: "Joseph Mwangi", firstName: "Joseph", pointId: POINT, pointName: "Mwangi Electronics, Kasarani", pointAddress: "Shop 4, Seasons Plaza, Nairobi", approved: true, joinedAt: "2026-12-08T08:38:02.264Z" };
const parcels = [
  { orderId: ORDER_COMING, orderNumber: "DC-10078", customerShortName: "Amina K.", items: "HP 250 G9", stage: "expected", paid: true },
  { orderId: ORDER_READY, orderNumber: "DC-10077", customerShortName: "Jane W.", items: "Lenovo ThinkPad T480", serialMasked: "••••4XYZ", stage: "ready", paid: true, collectBy: "2026-12-15T15:00:00.000Z" },
];
const earnings = {
  lines: [
    { ref: "held:DC-10090", kind: "sale", orderNumber: "DC-10090", kes: 300, status: "held", at: "2026-12-06T00:00:00.000Z", note: "Held for review: the customer or payer is your own number" },
    { ref: "AGB/0002", kind: "handover", orderNumber: "DC-10077", kes: 100, status: "due", at: "2026-12-05T10:00:00.000Z" },
    { ref: "sale_order:so1", kind: "sale", orderNumber: "DC-10077", kes: 675, status: "pending", at: "2026-12-04T10:00:00.000Z", note: "Until the customer has paid in full" },
  ],
  payouts: [{ ref: "AGP/0001", at: "2026-12-05T09:00:00.000Z", gross: 100, net: 95 }],
  totals: { pending: 675, due: 100, held: 300, paid: 0 },
};

const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
const realFetch = globalThis.fetch;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeAll(() => {
  process.env.ERP_BASE_URL = BASE;
  process.env.ERP_API_KEY = "dpk_test_key";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace("/api/public/v1/commerce", "");
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ method: init?.method ?? "GET", path: path + url.search, body });
    if (path === "/agents") {
      const phone = url.searchParams.get("phone");
      if (phone === PHONE) return reply(agent);
      if (phone === "+254733000333") return reply({ ...agent, agentId: NEW_AGENT, name: "Njeri Wambui", firstName: "Njeri", pointId: null, pointName: null, pointAddress: null, approved: false });
      return reply({ error: "Not a Deed Xpress agent" }, 404);
    }
    if (path === `/agents/${AGENT}/parcels`) return reply(parcels);
    if (path === `/agents/${AGENT}/earnings`) return reply(earnings);
    if (path === "/parcels/scan") {
      if (body?.orderNumber === "DC-10078") return reply({ ok: true, orderId: ORDER_COMING, orderNumber: "DC-10078", customerShortName: "Amina K.", alreadyIn: false });
      return reply({ error: `${String(body?.orderNumber)} isn't addressed to your point. Don't accept it; the rider takes it back.` }, 409);
    }
    if (path === `/orders/${ORDER_READY}/handover`) {
      if (body?.code === "4821") return reply({ ok: true, orderNumber: "DC-10077" });
      if (body?.code === "0000") return reply({ locked: true, until: "2026-12-08T12:15:00.000Z" });
      return reply({ wrong: true, triesLeft: 3 });
    }
    if (path === `/orders/${ORDER_READY}/collection-code`) return reply({ sent: true });
    return reply({ error: "Not found" }, 404);
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
  delete process.env.ERP_BASE_URL;
  delete process.env.ERP_API_KEY;
});
beforeEach(() => {
  calls.length = 0;
  sms.sent.length = 0;
});

describe("Deed Xpress agents come from the ERP on a live site", () => {
  it("signs in an agent the ERP knows, and nobody else", async () => {
    const a = await getAgentByPhone(PHONE);
    expect(a).toMatchObject({ agentId: AGENT, firstName: "Joseph", pointId: POINT, pointName: "Mwangi Electronics, Kasarani", approved: true });
    expect(a!.joinedAt.toISOString()).toBe("2026-12-08T08:38:02.264Z");
    expect(await getAgentByPhone("+254799999999")).toBeNull();
  });

  it("an approved applicant whose point staff haven't switched on can't sell yet", async () => {
    const a = await getAgentByPhone("+254733000333");
    expect(a).toMatchObject({ agentId: NEW_AGENT, pointId: "", approved: false });
    const r = await sendPaymentLink(a!, "+254733000333", "0722000000", [{ productId: "x", quantity: 1 }]);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("isn't switched on") });
  });

  it("lists the point's parcels as the ERP holds them, never with a code", async () => {
    const list = await listParcels((await getAgentByPhone(PHONE))!);
    expect(list.map((p) => [p.orderNumber, p.erpOrderId, p.customer, p.stage])).toEqual([
      ["DC-10078", ORDER_COMING, "Amina K.", "expected"],
      ["DC-10077", ORDER_READY, "Jane W.", "ready"],
    ]);
    expect(list[1]!.serial).toBe("••••4XYZ");
    expect(list[1]!.collectBy?.toISOString()).toBe("2026-12-15T15:00:00.000Z");
    expect(JSON.stringify(list)).not.toMatch(/code/i);
  });

  it("a scan is the ERP's: it texts the customer, the store doesn't", async () => {
    const a = (await getAgentByPhone(PHONE))!;
    expect(await scanParcel(a, "DEED-ORDER:dc10078")).toEqual({ ok: true, orderNumber: "DC-10078", customer: "Amina K." });
    expect(calls.at(-1)).toEqual({ method: "POST", path: "/parcels/scan", body: { agentId: AGENT, orderNumber: "DC-10078" } });
    expect(await scanParcel(a, "DC-10099")).toEqual({ ok: false, message: "DC-10099 isn't addressed to your point. Don't accept it; the rider takes it back." });
    expect(await scanParcel(a, "hello")).toMatchObject({ ok: false });
    expect(sms.sent).toEqual([]);
  });

  it("the ERP checks the code; the agent hears only matched, wrong or locked", async () => {
    const a = (await getAgentByPhone(PHONE))!;
    expect(await handOver(a, PHONE, "DC-10077", "1111")).toEqual({ ok: false, reason: "wrong", triesLeft: 3 });
    expect(await handOver(a, PHONE, "DC-10077", "0000")).toEqual({ ok: false, reason: "locked", until: new Date("2026-12-08T12:15:00.000Z") });
    expect(await handOver(a, PHONE, "DC-10077", "4821")).toEqual({ ok: true, orderNumber: "DC-10077" });
    expect(calls.at(-1)).toEqual({ method: "POST", path: `/orders/${ORDER_READY}/handover`, body: { agentId: AGENT, code: "4821" } });
    // Not scanned in yet, or not at this point: refused without asking the ERP to check a code.
    const before = calls.length;
    expect(await handOver(a, PHONE, "DC-10078", "4821")).toMatchObject({ ok: false, reason: "not_ready" });
    expect(await handOver(a, PHONE, "DC-10555", "4821")).toMatchObject({ ok: false, reason: "not_here" });
    expect(calls.slice(before).some((c) => c.path.includes("/handover"))).toBe(false);
  });

  it("a customer's new code is issued and texted by the ERP", async () => {
    store.orders.set("store-order-1", { id: "store-order-1", state: "READY_TO_COLLECT", erpSaleOrderId: ORDER_READY });
    store.orders.set("store-order-2", { id: "store-order-2", state: "PAID", erpSaleOrderId: ORDER_COMING });
    expect(await reissueCollectionCode("store-order-1")).toBe(true);
    expect(calls.at(-1)).toMatchObject({ method: "POST", path: `/orders/${ORDER_READY}/collection-code` });
    expect(await reissueCollectionCode("store-order-2")).toBe(false);
    expect(sms.sent).toEqual([]);
  });

  it("earnings are the ERP commission ledger, with its totals", async () => {
    const e = await agentEarnings((await getAgentByPhone(PHONE))!, PHONE, new Date("2026-12-08T12:00:00Z"));
    expect(e).toMatchObject({ pending: 675, due: 100, held: 300, dueNet: 95, pendingWhy: "until the customer has paid in full" });
    expect(e.lines.map((l) => [l.label, l.kes, l.status])).toEqual([
      ["Sale DC-10090", 300, "held"],
      ["Hand-over DC-10077", 100, "due"],
      ["Payout 5 Dec", 95, "paid"],
      ["Sale DC-10077", 675, "pending"],
    ]);
    expect(e.month).toEqual({ total: 775, collections: 1, salesKes: 675 });
    expect(new Set(e.lines.map((l) => l.key)).size).toBe(e.lines.length);
  });
});
