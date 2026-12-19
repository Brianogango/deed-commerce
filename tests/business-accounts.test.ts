import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { verifyCode } from "@/lib/auth/otp";
import { hashPassword, verifyPassword } from "@/lib/business/crypto";
import { applyCompanyStatus, refreshOrgStatus, resubmitOrganisation } from "@/lib/business/organisation";
import { createResetLink, requestPasswordReset, resetWithCode, resetWithLink } from "@/lib/business/passwords";
import { createRequest, decide } from "@/lib/business/requests";
import type { BizSession } from "@/lib/business/session";
import { ALREADY_REGISTERED, finishSignup, startSignup } from "@/lib/business/signup";
import { db } from "@/lib/db";
import { applyForCredit, getCompany, getOrders, mockDecideCredit, mockMarkPaid, mockReviewCompany, paysUpfront } from "@/lib/erp/business";
import { devLastCode } from "@/lib/sms";

const stamp = Date.now().toString().slice(-9);
// A KRA PIN unique to this run: P + 9 digits + letter.
const kra = `P${stamp}Q`;
const phone = `+2547${stamp.slice(-8)}`;
const email = `admin.${stamp}@acme-test.co.ke`;
const details = { name: "Acme Test Ltd", kraPin: kra, registrationNumber: "PVT-TEST", address: "Acme House, Ngong Road, Nairobi", person: "Wanjiru Kamau", title: "Managing Director", email, phone: `07${stamp.slice(-8)}` };
const PASSWORD = "blue tractor in nyeri";
let orgId = "";
let adminId = "";
let companyId = "";

beforeAll(() => {
  delete process.env.ERP_BASE_URL;
  delete process.env.SMS_PROVIDER;
  delete process.env.SITE_ENV;
});

afterAll(async () => {
  if (orgId) {
    await db.purchaseRequest.deleteMany({ where: { organisationId: orgId } });
    await db.businessAddress.deleteMany({ where: { organisationId: orgId } });
    await db.businessUser.deleteMany({ where: { organisationId: orgId } });
    await db.approvalRule.deleteMany({ where: { organisationId: orgId } });
    await db.organisation.delete({ where: { id: orgId } });
  }
  await db.otpCode.deleteMany({ where: { phone } });
  await db.$disconnect();
});

describe("registering an organisation (A1.14)", () => {
  let token = "";
  it("checks the details, then texts a code; nothing is created yet", async () => {
    expect(await startSignup({ ...details, kraPin: "123" }, PASSWORD, null)).toMatchObject({ ok: false });
    expect(await startSignup({ ...details, email: "me@gmail.com" }, PASSWORD, null)).toMatchObject({ ok: false, error: expect.stringMatching(/work email/) });
    const r = await startSignup(details, PASSWORD, null);
    expect(r.ok).toBe(true);
    token = r.ok ? r.token : "";
    expect(await db.organisation.findFirst({ where: { kraPin: kra } })).toBeNull();
    expect(devLastCode(phone)).toMatch(/^\d{6}$/);
  });
  it("a sign-up code never signs anyone in to the shop", async () => {
    expect(await verifyCode(phone, devLastCode(phone)!)).toMatchObject({ ok: false });
  });
  it("a wrong code is refused; the right one creates the organisation with its administrator", async () => {
    expect(await finishSignup(token, "000000")).toMatchObject({ ok: false });
    const r = await finishSignup(token, devLastCode(phone)!);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    orgId = r.organisationId;
    adminId = r.userId;
    const org = await db.organisation.findUniqueOrThrow({ where: { id: orgId }, include: { users: true, rules: true } });
    companyId = org.erpCompanyId!;
    expect(org.status).toBe("pending_review");
    expect(org.address).toBe(details.address);
    expect(org.users[0]).toMatchObject({ email, phone, roles: ["admin", "approver", "finance", "requester"] });
    expect(verifyPassword(PASSWORD, org.users[0]!.passwordHash)).toBe(true);
    expect(org.rules.length).toBeGreaterThan(0);
    // The pending sign-up is used up.
    expect(await finishSignup(token, devLastCode(phone)!)).toMatchObject({ ok: false, restart: true });
  });
  it("the same company can't register twice: the second person is told to ask for an invite", async () => {
    const r = await startSignup({ ...details, email: `other.${stamp}@acme-test.co.ke` }, PASSWORD, null);
    expect(r).toEqual({ ok: false, error: ALREADY_REGISTERED });
  });
});

describe("Deed's review (A1.14)", () => {
  it("a new company pays upfront with no credit line", async () => {
    const c = await getCompany(companyId);
    expect(paysUpfront(c)).toBe(true);
    expect(c.paidOrders).toBe(0);
  });
  it("a portal visit picks up the outcome from the ERP when the webhook was missed", async () => {
    mockReviewCompany(companyId, "declined", "KRA PIN doesn't match the name.");
    const org = await db.organisation.findUniqueOrThrow({ where: { id: orgId } });
    const fresh = await refreshOrgStatus({ ...org, statusCheckedAt: null });
    expect(fresh.status).toBe("declined");
    expect((await db.organisation.findUniqueOrThrow({ where: { id: orgId } })).declineReason).toBe("KRA PIN doesn't match the name.");
  });
  it("after a decline the administrator corrects the details and Deed reviews again", async () => {
    expect(await resubmitOrganisation(orgId, { name: "Acme Test Limited", kraPin: "bad", registrationNumber: "" })).toMatchObject({ ok: false });
    expect(await resubmitOrganisation(orgId, { name: "Acme Test Limited", kraPin: kra, registrationNumber: "PVT-TEST" })).toEqual({ ok: true });
    const org = await db.organisation.findUniqueOrThrow({ where: { id: orgId } });
    expect(org).toMatchObject({ name: "Acme Test Limited", status: "pending_review", declineReason: null });
  });
  it("the company.status_changed webhook opens the organisation; unknown companies are refused", async () => {
    expect(await applyCompanyStatus("co_nobody", "active")).toBe(false);
    mockReviewCompany(companyId, "active");
    expect(await applyCompanyStatus(companyId, "active")).toBe(true);
    expect((await db.organisation.findUniqueOrThrow({ where: { id: orgId } })).status).toBe("active");
  });
});

describe("forgotten passwords (§9)", () => {
  it("an SMS code resets the password, clears a lockout and signs out old sessions", async () => {
    await db.businessUser.update({ where: { id: adminId }, data: { failedLogins: 4, lockedUntil: new Date(Date.now() + 60_000) } });
    const old = await db.businessSession.create({ data: { userId: adminId, tokenHash: `old-${stamp}`, expiresAt: new Date(Date.now() + 3_600_000) } });
    await requestPasswordReset(email.toUpperCase(), null);
    const code = devLastCode(phone)!;
    expect(await resetWithCode(email, code, "short")).toMatchObject({ ok: false });
    expect(await resetWithCode(email, code, "green mango in kisumu")).toEqual({ ok: true, userId: adminId });
    const u = await db.businessUser.findUniqueOrThrow({ where: { id: adminId } });
    expect(verifyPassword("green mango in kisumu", u.passwordHash)).toBe(true);
    expect(u).toMatchObject({ failedLogins: 0, lockedUntil: null });
    expect((await db.businessSession.findUniqueOrThrow({ where: { id: old.id } })).revokedAt).not.toBeNull();
    // A used code can't be used again.
    expect(await resetWithCode(email, code, "another phrase here")).toMatchObject({ ok: false });
  });
  it("an unknown email gets the same silence and no SMS", async () => {
    await expect(requestPasswordReset(`nobody.${stamp}@acme-test.co.ke`, null)).resolves.toBeUndefined();
  });
  it("an administrator's reset link works once, for a colleague in the same organisation only", async () => {
    const colleague = await db.businessUser.create({ data: { organisationId: orgId, email: `req.${stamp}@acme-test.co.ke`, name: "Otieno Req", roles: ["requester"], passwordHash: hashPassword(PASSWORD) } });
    expect(await createResetLink(adminId, orgId, adminId)).toMatchObject({ ok: false });
    expect(await createResetLink(adminId, "another-org", colleague.id)).toMatchObject({ ok: false });
    const link = await createResetLink(adminId, orgId, colleague.id);
    expect(link.ok).toBe(true);
    const token = link.ok ? link.url.split("/b/reset/")[1]! : "";
    expect(await resetWithLink(token, "red bicycle at the coast")).toEqual({ ok: true, userId: colleague.id });
    expect(await resetWithLink(token, "red bicycle at the coast")).toMatchObject({ ok: false });
    // Two submissions of one link at the same moment: only one goes through.
    const again = await createResetLink(adminId, orgId, colleague.id);
    const raceToken = again.ok ? again.url.split("/b/reset/")[1]! : "";
    const both = await Promise.all([resetWithLink(raceToken, "green tractor in the hills"), resetWithLink(raceToken, "blue canoe on the river")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
  });
});

describe("paying upfront until credit (/business promise)", () => {
  async function sessionFor(userId: string): Promise<BizSession> {
    const user = await db.businessUser.findUniqueOrThrow({ where: { id: userId }, include: { organisation: true } });
    return { id: `s-${userId}`, userId, tokenHash: "x", mfaVerifiedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000), revokedAt: null, createdAt: new Date(), user } as BizSession;
  }
  it("the final approval places an upfront order with a proforma; a paid order counts toward credit", async () => {
    const dh = await db.businessUser.create({ data: { organisationId: orgId, email: `dh.${stamp}@acme-test.co.ke`, name: "Dept Head", title: "Department head", roles: ["approver"], passwordHash: hashPassword(PASSWORD), totpEnabledAt: new Date() } });
    const requester = await db.businessUser.findFirstOrThrow({ where: { organisationId: orgId, roles: { equals: ["requester"] } } });
    const r = await createRequest(await sessionFor(requester.id), { lines: [{ productId: "p-logitech-m185", quantity: 2 }], costCentre: "ICT-01", deliverTo: "Head office", reason: "Docks" });
    expect(r.ok).toBe(true);
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId } });
    expect(req).toMatchObject({ paymentMethod: "upfront", creditWithin: true, creditShortfall: 0 });
    expect((await decide(await sessionFor(dh.id), req.id, "approve")).ok).toBe(true);
    const done = await db.purchaseRequest.findUniqueOrThrow({ where: { id: req.id } });
    expect(done.state).toBe("ordered");
    const order = (await getOrders(companyId)).find((o) => o.orderNumber === done.orderNumber)!;
    expect(order.status).toBe("awaiting_payment");
    expect(order.payment).toMatchObject({ amount: done.total, account: done.orderNumber });
    mockMarkPaid(companyId, done.orderNumber!);
    expect((await getCompany(companyId)).paidOrders).toBe(1);
  });
  it("a granted credit line switches later orders to credit", async () => {
    await applyForCredit(companyId, { requestedLimit: 500_000, termsDays: 30, contactName: "Finance", contactPhone: phone });
    expect((await getCompany(companyId)).creditApplication?.status).toBe("under_review");
    mockDecideCredit(companyId, true);
    const c = await getCompany(companyId);
    expect(c.creditLimit).toBe(500_000);
    expect(paysUpfront(c)).toBe(false);
  });
});

describe("linking to the company in the ERP", () => {
  it("a company Deed already knows is found by KRA PIN, then shows as on the portal once registered", async () => {
    const { lookupCompany, registerCompany, AlreadyRegisteredError } = await import("@/lib/erp/business");
    expect(await lookupCompany("P099999999Z")).toEqual({ found: false });
    const known = await lookupCompany("p051111111k");
    expect(known).toMatchObject({ found: true, name: "Kilimo Fresh Limited", onPortal: false });
    const input = { name: "Kilimo Fresh Limited", kraPin: "P051111111K", contactName: "Jane", contactTitle: "Managing Director", contactEmail: "jane@kilimo.co.ke", contactPhone: "+254712345678" };
    expect(await registerCompany(input)).toMatchObject({ companyId: "co_known_kilimo", matchedCompany: true });
    expect(await lookupCompany("P051111111K")).toMatchObject({ onPortal: true });
    // The ERP refuses a second account for the same company.
    await expect(registerCompany(input)).rejects.toBeInstanceOf(AlreadyRegisteredError);
  });
});
