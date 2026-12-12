import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  mock: false,
  calls: [] as string[],
  replies: new Map<string, unknown>(),
  customers: new Map<string, { erpContactId: string | null }>(),
}));

vi.mock("@/lib/erp/client", () => ({ isMockMode: () => h.mock }));
vi.mock("@/lib/erp/call", async (orig) => ({
  ...(await orig<typeof import("@/lib/erp/call")>()),
  erpCall: async (_m: string, path: string) => {
    h.calls.push(path);
    return h.replies.get(path.split("?")[0]!) ?? null;
  },
}));
vi.mock("@/lib/db", () => ({
  db: {
    customer: {
      updateMany: async ({ where, data }: { where: { id: string; erpContactId: null }; data: { erpContactId: string } }) => {
        const taken = [...h.customers.entries()].some(([id, c]) => id !== where.id && c.erpContactId === data.erpContactId);
        if (taken) throw new Error("Unique constraint failed");
        const c = h.customers.get(where.id);
        if (c && c.erpContactId === null) c.erpContactId = data.erpContactId;
        return { count: 1 };
      },
      findUnique: async ({ where }: { where: { id: string } }) => h.customers.get(where.id) ?? null,
    },
  },
}));

const { erpContactFor, myRepairs, parseShopDevice, parseShopPurchase, shopPurchases } = await import("@/lib/erp/customers");

const me = (erpContactId: string | null = null) => ({ id: "cus1", phone: "+254712345678", erpContactId });

beforeEach(() => {
  h.mock = false;
  h.calls = [];
  h.replies.clear();
  h.customers.clear();
  h.customers.set("cus1", { erpContactId: null });
});

describe("linking the account to its ERP contact", () => {
  it("never looks up a number the session hasn't proven", async () => {
    expect(await erpContactFor(me(), false)).toBeNull();
    expect(await myRepairs(me(), false)).toEqual([]);
    expect(h.calls).toEqual([]);
  });
  it("looks up by phone once, then keeps the id", async () => {
    h.replies.set("/customers/lookup", { contactId: "ct1" });
    expect(await erpContactFor(me(), true)).toBe("ct1");
    expect(h.calls).toEqual(["/customers/lookup?phone=%2B254712345678"]);
    expect(h.customers.get("cus1")!.erpContactId).toBe("ct1");
    h.calls = [];
    expect(await erpContactFor(me("ct1"), true)).toBe("ct1");
    expect(h.calls).toEqual([]);
  });
  it("does not take a contact another account already holds", async () => {
    h.customers.set("cus2", { erpContactId: "ct1" });
    h.replies.set("/customers/lookup", { contactId: "ct1" });
    expect(await erpContactFor(me(), true)).toBeNull();
  });
  it("is null when the ERP has no contact yet", async () => {
    expect(await erpContactFor(me(), true)).toBeNull();
  });
});

describe("what the ERP sends back", () => {
  it("keeps only masked serials", () => {
    const p = parseShopPurchase({ number: "INV/1", date: "2026-10-18", total: 46500, balance: 0, status: "paid", items: [{ description: "Laptop", qty: 1, serialMasked: "5CG9123ABC" }, { description: "Bag", qty: 2, serialMasked: "••••3ABC" }] });
    expect(p!.items).toEqual([{ description: "Laptop", qty: 1 }, { description: "Bag", qty: 2, serialMasked: "••••3ABC" }]);
    expect(parseShopDevice({ serialRef: "w1", model: "HP", serialMasked: "5CG9123ABC", warranty: { status: "active", daysLeft: 12 } })).toEqual({ serialRef: "w1", serialMasked: undefined, model: "HP", warranty: { status: "active", daysLeft: 12 } });
  });
  it("drops rows it can't read", async () => {
    expect(parseShopPurchase({ number: "INV/1", date: "18/10/2026" })).toBeNull();
    h.replies.set("/customers/ct1/orders", [{ number: "INV/1", date: "2026-10-18", total: "100", balance: 40, status: "part_paid", items: [] }, { nope: true }]);
    expect(await shopPurchases("ct1")).toEqual([{ number: "INV/1", date: "2026-10-18", total: 100, balance: 40, status: "part_paid", items: [] }]);
  });
});

describe("repairs", () => {
  it("go by contact once linked", async () => {
    h.replies.set("/customers/ct1/repairs", [{ repairId: "r1", number: "REP/1", state: "ready", device: "HP", updatedAt: "2026-12-01T00:00:00Z" }]);
    const list = await myRepairs(me("ct1"), true);
    expect(list.map((r) => r.number)).toEqual(["REP/1"]);
    expect(h.calls).toEqual(["/customers/ct1/repairs"]);
  });
  it("fall back to the phone when there is no contact", async () => {
    await myRepairs(me(), true);
    expect(h.calls).toEqual(["/customers/lookup?phone=%2B254712345678", "/repairs?customerPhone=%2B254712345678"]);
  });
});
