import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/sms", () => ({ sendSms: async () => {}, smsConfigured: () => false, devLastCode: () => undefined }));

import { DecidedNotice } from "@/components/business/DecidedNotice";
import { orderPlacedMessage } from "@/lib/business/approval-message";
import { hashPassword } from "@/lib/business/crypto";
import { decide } from "@/lib/business/requests";
import { DEFAULT_RULES } from "@/lib/business/routing";
import type { BizSession } from "@/lib/business/session";
import { db } from "@/lib/db";
import { placedOrder } from "@/lib/erp/business";

const pay = { proforma: "PI/2026/0031", amount: 400, paybill: "400200", account: "QUO/2026/0002", payBy: "2026-12-20" };

describe("the approval message follows how the company pays (item 1)", () => {
  const base = { requestNumber: "PR-0402", orderNumber: "QUO/2026/0002" };
  it("an upfront company hears about its proforma, never about credit", () => {
    const issued = orderPlacedMessage({ ...base, paymentMethod: "upfront", order: { status: "awaiting_payment", payment: pay, total: 400 }, company: null });
    expect(issued).toBe("PR-0402 approved. Deed issued proforma PI/2026/0031 for KES 400. Pay it under Orders and LPOs.");
    expect(issued).not.toMatch(/credit/);
    expect(orderPlacedMessage({ ...base, paymentMethod: "upfront", order: { status: "awaiting_quote", total: 400 }, company: null })).toMatch(/Deed is confirming the prices; you can pay once Deed issues the proforma/);
    // The ERP not answering: no payment details made up.
    const unknown = orderPlacedMessage({ ...base, paymentMethod: "upfront", order: null, company: null });
    expect(unknown).toMatch(/We'll confirm the proforma shortly/);
    expect(unknown).not.toMatch(/PI\/|credit/);
  });
  it("a credit company hears about its credit, with how much is used", () => {
    expect(orderPlacedMessage({ ...base, paymentMethod: "company_credit", order: { status: "preparing", total: 400 }, company: { creditLimit: 1_500_000, creditUsed: 660_400 } })).toBe(
      "PR-0402 approved. Order QUO/2026/0002 sent to Deed on your company credit (KES 660,400 of 1,500,000 used).",
    );
    expect(orderPlacedMessage({ ...base, paymentMethod: "company_credit", order: { status: "awaiting_credit_approval", total: 400 }, company: { creditLimit: 1000, creditUsed: 1400 } })).toMatch(/over the credit left .*finance team confirms it first/);
  });
});

describe("the portal shows only what the ERP issued (item 2)", () => {
  it("payment details only with an ERP proforma", () => {
    expect(placedOrder("upfront", { erpOrderId: "so1", orderNumber: "QUO/2026/0002", status: "awaiting_payment", payment: pay })).toMatchObject({ status: "awaiting_payment", payment: pay });
    expect(placedOrder("upfront", { erpOrderId: "so1", orderNumber: "QUO/2026/0002", status: "awaiting_quote" })).toEqual({ erpOrderId: "so1", orderNumber: "QUO/2026/0002", status: "awaiting_quote" });
    // "Pay" with nothing issued to pay against is still waiting for Deed.
    expect(placedOrder("upfront", { erpOrderId: "so1", orderNumber: "QUO/2026/0002", status: "awaiting_payment" })).toMatchObject({ status: "awaiting_quote" });
    // An older ERP without a status: read from what it returned.
    expect(placedOrder("upfront", { erpOrderId: "so1", orderNumber: "QUO/2026/0002" }).status).toBe("awaiting_quote");
    expect(placedOrder("company_credit", { erpOrderId: "so1", orderNumber: "SO/2026/0002" }).status).toBe("preparing");
  });
});

describe("approving against the ERP (items 1, 2 and 3)", () => {
  const stamp = Date.now().toString();
  const companyId = `co_sync_${stamp}`;
  const realFetch = global.fetch;
  const ids: Record<string, string> = {};
  let orgId = "";
  let orderBody: Record<string, unknown> | null = null;
  let erpOrders: unknown[] = [];

  async function sessionFor(key: string): Promise<BizSession> {
    const user = await db.businessUser.findUniqueOrThrow({ where: { id: ids[key] }, include: { organisation: true } });
    return { id: `s-${key}`, userId: user.id, tokenHash: "x", mfaVerifiedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000), revokedAt: null, createdAt: new Date(), user } as BizSession;
  }

  beforeAll(async () => {
    process.env.ERP_BASE_URL = "https://test-erp.example";
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname.replace("/api/public/v1/commerce", "");
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      if (path === `/companies/${companyId}`) return json({ companyId, status: "active", creditTermsDays: 30, creditLimit: 0, creditUsed: 0, overdue: 0, paidOrders: 0 });
      if (path === `/companies/${companyId}/orders`) return json({ data: erpOrders });
      if (path === "/orders" && init?.method === "POST") {
        orderBody = JSON.parse(String(init.body));
        return json({ erpOrderId: "so_1", orderNumber: "QUO/2026/0002", created: true, status: "awaiting_quote" }, 201);
      }
      return json({ error: "Not found" }, 404);
    }) as unknown as typeof fetch;
    const org = await db.organisation.create({ data: { name: "QA Claude Test Ltd", kraPin: `P${stamp.slice(-9)}S`, status: "active", erpCompanyId: companyId, rules: { create: DEFAULT_RULES.map((r) => ({ ...r })) } } });
    orgId = org.id;
    for (const [key, name, title, roles, phone] of [
      ["req", "QA Claude Tester", "Office manager", ["requester"], "+254712345678"],
      ["fh", "Faith Finance", "Finance head", ["approver", "finance"], null],
    ] as const) {
      const u = await db.businessUser.create({ data: { organisationId: org.id, email: `${key}.${stamp}@sync.example`, name, title, phone, roles: [...roles], passwordHash: hashPassword("blue tractor in nyeri"), totpEnabledAt: new Date() } });
      ids[key] = u.id;
    }
  });

  afterAll(async () => {
    global.fetch = realFetch;
    delete process.env.ERP_BASE_URL;
    await db.purchaseRequest.deleteMany({ where: { organisationId: orgId } });
    await db.businessAddress.deleteMany({ where: { organisationId: orgId } });
    await db.businessUser.deleteMany({ where: { organisationId: orgId } });
    await db.approvalRule.deleteMany({ where: { organisationId: orgId } });
    await db.organisation.delete({ where: { id: orgId } });
    await db.$disconnect();
  });

  it("sends the requester, approver, delivery and reason, and says what the ERP did", async () => {
    // A small request: the default rules send it to the Finance head.
    await db.purchaseRequest.create({
      data: {
        organisationId: orgId, number: "PR-0402", requesterId: ids.req!, reason: "Replace the reception mouse", costCentre: "ADMIN-01",
        neededBy: new Date("2026-12-20T00:00:00Z"), deliverTo: "Kilimo House, 3rd floor", lines: [{ productId: "p1", name: "Mouse", quantity: 1, unitPrice: 400 }], total: 400,
        route: [{ position: "Finance head", approverId: ids.fh!, approverName: "Faith Finance", status: "waiting" }], paymentMethod: "upfront", creditWithin: true,
      },
    });
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId, number: "PR-0402" } });
    const r = await decide(await sessionFor("fh"), req.id, "approve");
    expect(r).toEqual({ ok: true, ordered: "QUO/2026/0002", orderStatus: "awaiting_quote" });
    expect(orderBody).toMatchObject({
      paymentMethod: "upfront", companyId, requestNumber: "PR-0402", deliverTo: "Kilimo House, 3rd floor", neededBy: "2026-12-20", reason: "Replace the reception mouse",
      requester: { name: "QA Claude Tester", email: `req.${stamp}@sync.example`, phone: "+254712345678", jobTitle: "Office manager" },
      approver: { name: "Faith Finance", position: "Finance head", at: expect.any(String) },
    });

    // The ERP hasn't issued the proforma: the approver is told so, with no payment details.
    erpOrders = [{ orderNumber: "QUO/2026/0002", lpo: null, items: "1 × Mouse", total: 400, delivery: "Kilimo House", status: "awaiting_quote" }];
    const waiting = JSON.stringify(await DecidedNotice({ organisationId: orgId, number: "PR-0402" }));
    expect(waiting).toMatch(/Deed is confirming the prices/);
    expect(waiting).not.toMatch(/credit/);

    // Sales press Send to customer: now the ERP's own PFI number shows.
    erpOrders = [{ ...(erpOrders[0] as object), status: "awaiting_payment", payment: pay }];
    expect(JSON.stringify(await DecidedNotice({ organisationId: orgId, number: "PR-0402" }))).toMatch(/Deed issued proforma PI\/2026\/0031 for KES 400/);
  });

});
