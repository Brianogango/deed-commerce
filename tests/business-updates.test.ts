import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidatePath: () => {}, revalidateTag: () => {} }));
const sent: { to: string; text: string }[] = [];
vi.mock("@/lib/sms", () => ({ sendSms: async (to: string, text: string) => void sent.push({ to, text }), smsConfigured: () => false, devLastCode: () => undefined }));
const devLastSms = (to: string) => [...sent].reverse().find((m) => m.to === to)?.text;

import { hashPassword } from "@/lib/business/crypto";
import { applyOrderChange, applyQuotationChange } from "@/lib/business/erp-updates";
import { createRequest, decide } from "@/lib/business/requests";
import { DEFAULT_RULES } from "@/lib/business/routing";
import type { BizSession } from "@/lib/business/session";
import { db } from "@/lib/db";
import { getOrders, getQuotation, getQuotations } from "@/lib/erp/business";

/** Deed tells the portal when things change; quotations are accepted through the approval rules. */
const stamp = Date.now().toString();
const companyId = `co_upd_${stamp}`;
let orgId = "";
const ids: Record<string, string> = {};

async function sessionFor(key: string): Promise<BizSession> {
  const user = await db.businessUser.findUniqueOrThrow({ where: { id: ids[key] }, include: { organisation: true } });
  return { id: `s-${key}`, userId: user.id, tokenHash: "x", mfaVerifiedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000), revokedAt: null, createdAt: new Date(), user } as BizSession;
}

beforeAll(async () => {
  delete process.env.ERP_BASE_URL;
  delete process.env.SMS_PROVIDER;
  const org = await db.organisation.create({ data: { name: "Updates Ltd", kraPin: `P${stamp.slice(-9)}U`, status: "active", erpCompanyId: companyId, rules: { create: DEFAULT_RULES.map((r) => ({ ...r })) } } });
  orgId = org.id;
  for (const [key, title, roles, phone] of [
    ["admin", "Managing Director", ["admin", "approver"], `+2547${stamp.slice(-8)}`],
    ["req", null, ["requester"], `+2541${stamp.slice(-8)}`],
    ["dh", "Department head", ["approver"], null],
    ["fh", "Finance head", ["approver", "finance"], null],
  ] as const) {
    const u = await db.businessUser.create({ data: { organisationId: org.id, email: `${key}.${stamp}@upd.example`, name: key, title, phone, roles: [...roles], passwordHash: hashPassword("blue tractor in nyeri"), totpEnabledAt: new Date() } });
    ids[key] = u.id;
  }
});

afterAll(async () => {
  await db.purchaseRequest.deleteMany({ where: { organisationId: orgId } });
  await db.businessRfq.deleteMany({ where: { organisationId: orgId } });
  await db.businessAddress.deleteMany({ where: { organisationId: orgId } });
  await db.businessUser.deleteMany({ where: { organisationId: orgId } });
  await db.approvalRule.deleteMany({ where: { organisationId: orgId } });
  await db.organisation.delete({ where: { id: orgId } });
  await db.$disconnect();
});

describe("accepting a quotation (A4.4)", () => {
  it("becomes a purchase request at the quoted prices, routed by amount; the last approval accepts it in the ERP", async () => {
    const q = await getQuotation(companyId, "Q-1182");
    expect(q).toMatchObject({ status: "ready", total: 568800 });
    const r = await createRequest(await sessionFor("req"), { lines: [], costCentre: "ICT-01", deliverTo: "Head office", reason: "Accepting Q-1182", quotationNumber: "Q-1182" });
    expect(r).toMatchObject({ ok: true });
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId, quotationNumber: "Q-1182" } });
    expect(req.total).toBe(568800);
    expect((req.route as { position: string }[]).map((s) => s.position)).toEqual(["Finance head", "Managing Director"]);
    // One request per quotation.
    expect(await createRequest(await sessionFor("req"), { lines: [], costCentre: "ICT-01", deliverTo: "Head office", reason: "Again", quotationNumber: "Q-1182" })).toMatchObject({ ok: false, error: expect.stringMatching(/already has a purchase request/) });
    // An unknown or used-up quotation can't be accepted.
    expect(await createRequest(await sessionFor("req"), { lines: [], costCentre: "ICT-01", deliverTo: "Head office", reason: "x", quotationNumber: "Q-NOPE" })).toMatchObject({ ok: false });

    expect((await decide(await sessionFor("fh"), req.id, "approve")).ok).toBe(true);
    const done = await decide(await sessionFor("admin"), req.id, "approve");
    expect(done).toMatchObject({ ok: true, ordered: expect.any(String) });
    expect((await getQuotations(companyId)).find((x) => x.number === "Q-1182")?.status).toBe("accepted");
  });
});

describe("Deed tells the portal when things change", () => {
  it("an order moving on texts the requester and keeps the request in step", async () => {
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId, quotationNumber: "Q-1182" } });
    const reqPhone = (await db.businessUser.findUniqueOrThrow({ where: { id: ids.req } })).phone!;
    expect(await applyOrderChange({ company_id: companyId, order_number: req.orderNumber!, status: "preparing", previous: "awaiting_payment" })).toBe(true);
    expect(devLastSms(reqPhone)).toMatch(/payment for order .* is in/);
    expect(await applyOrderChange({ company_id: companyId, order_number: req.orderNumber!, status: "delivered", previous: "preparing" })).toBe(true);
    expect(devLastSms(reqPhone)).toMatch(/has been delivered/);
    expect((await db.purchaseRequest.findUniqueOrThrow({ where: { id: req.id } })).state).toBe("delivered");
    expect(await applyOrderChange({ company_id: "co_nobody", order_number: "X", status: "delivered" })).toBe(false);
    expect((await getOrders(companyId)).length).toBeGreaterThan(0);
  });
  it("follows the order when Sales confirms it under a new SO/ number", async () => {
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId, quotationNumber: "Q-1182" } });
    const old = req.orderNumber!;
    expect(await applyOrderChange({ company_id: companyId, order_number: "SO/2027/0001", previous_number: old, status: "delivered", previous: "preparing" })).toBe(true);
    expect((await db.purchaseRequest.findUniqueOrThrow({ where: { id: req.id } })).orderNumber).toBe("SO/2027/0001");
  });
  it("an order Deed placed for them texts the administrators", async () => {
    const adminPhone = (await db.businessUser.findUniqueOrThrow({ where: { id: ids.admin } })).phone!;
    await applyOrderChange({ company_id: companyId, order_number: "SO-PHONE-1", status: "preparing" });
    expect(devLastSms(adminPhone)).toMatch(/order SO-PHONE-1 is confirmed/);
  });
  it("a ready quotation texts the administrators and whoever asked for it", async () => {
    await db.businessRfq.create({ data: { organisationId: orgId, number: "RFQ-77", requesterId: ids.req!, text: "Rugged tablets" } });
    const reqPhone = (await db.businessUser.findUniqueOrThrow({ where: { id: ids.req } })).phone!;
    const adminPhone = (await db.businessUser.findUniqueOrThrow({ where: { id: ids.admin } })).phone!;
    expect(await applyQuotationChange({ company_id: companyId, number: "RFQ-77", status: "ready", total: 900000, for_text: "20 rugged tablets" })).toBe(true);
    expect(devLastSms(reqPhone)).toMatch(/quotation RFQ-77 for 20 rugged tablets is ready, KES 900,000/);
    expect(devLastSms(adminPhone)).toMatch(/RFQ-77/);
  });
});
