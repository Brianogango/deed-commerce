import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { decryptSecret, encryptSecret, hashPassword, passwordProblem, totpCode, verifyPassword, verifyTotp } from "@/lib/business/crypto";
import { createRequest, decide } from "@/lib/business/requests";
import { can, needsSecondFactor } from "@/lib/business/roles";
import { buildRoute, DEFAULT_RULES, gapMessage, onlyApprover, pickRule, resolve, ruleWarnings, stepLabel } from "@/lib/business/routing";
import type { BizSession } from "@/lib/business/session";
import { db } from "@/lib/db";

describe("business sign-in security (§9)", () => {
  it("TOTP matches the RFC 6238 test vector and allows one step of drift", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // "12345678901234567890"
    expect(totpCode(secret, 59_000)).toBe("287082");
    expect(totpCode(secret, 1_111_111_109_000)).toBe("081804");
    expect(verifyTotp(secret, "287082", 59_000 + 30_000)).toBe(true);
    expect(verifyTotp(secret, "287082", 59_000 + 90_000)).toBe(false);
    expect(verifyTotp(secret, "12345", 59_000)).toBe(false);
  });
  it("hashes passwords with scrypt and rejects weak ones", () => {
    const h = hashPassword("correct horse battery");
    expect(h).not.toContain("correct");
    expect(verifyPassword("correct horse battery", h)).toBe(true);
    expect(verifyPassword("wrong horse battery", h)).toBe(false);
    expect(passwordProblem("short")).not.toBeNull();
    expect(passwordProblem("password123456")).not.toBeNull();
    expect(passwordProblem("blue tractor in nyeri")).toBeNull();
  });
  it("encrypts authenticator secrets at rest", () => {
    const blob = encryptSecret("JBSWY3DPEHPK3PXP");
    expect(blob).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptSecret(blob)).toBe("JBSWY3DPEHPK3PXP");
    expect(() => decryptSecret(blob.slice(0, -4) + "AAAA")).toThrow();
  });
  it("approvers, finance and admins need a second factor; requesters don't", () => {
    expect(needsSecondFactor(["requester"])).toBe(false);
    expect(needsSecondFactor(["requester", "approver"])).toBe(true);
    expect(needsSecondFactor(["finance"])).toBe(true);
    expect(can(["requester"], "approve")).toBe(false);
  });
});

describe("approval routing (A4.8)", () => {
  const rules = DEFAULT_RULES.map((r) => ({ ...r, active: true }));
  const people = [
    { id: "dh", name: "Dept Head", title: "Department head", roles: ["approver"], active: true, delegateId: null },
    { id: "fh", name: "Fin Head", title: "Finance head", roles: ["approver", "finance"], active: true, delegateId: null },
    { id: "md-old", name: "Old MD", title: "Managing Director", roles: ["approver"], active: false, delegateId: "md-new" },
    { id: "md-new", name: "New MD", title: "Deputy", roles: ["approver"], active: true, delegateId: null },
  ];
  it("picks the rule by amount, and off-catalogue first", () => {
    expect(pickRule(rules, 54_600, false)!.steps).toEqual(["Department head"]);
    expect(pickRule(rules, 100_000, false)!.steps).toEqual(["Department head", "Finance head"]);
    expect(pickRule(rules, 568_800, false)!.steps).toEqual(["Finance head", "Managing Director"]);
    expect(pickRule(rules, 5_000, true)!.steps).toEqual(["Procurement"]);
  });
  it("follows the delegate of a deactivated approver, and never routes to the requester", () => {
    expect(resolve("Managing Director", people, "x")!.id).toBe("md-new");
    expect(resolve("Department head", people, "dh")).toBeNull();
  });
  it("routes by the approval rules alone: Deed doesn't see the company's budgets", () => {
    expect(buildRoute(rules, people, { total: 50_000, offCatalogue: false, requesterId: "r" }).map((s) => s.position)).toEqual(["Department head"]);
  });

  it("a request below every active rule goes to the fallback approver, not the next rule up", () => {
    const off = rules.map((r, i) => (i === 0 ? { ...r, active: false } : r));
    expect(pickRule(off, 400, false)).toBeNull();
    const route = buildRoute(off, people, { total: 400, offCatalogue: false, requesterId: "fh" });
    expect(route.map((s) => [s.position, s.approverId])).toEqual([["Managing Director", "md-new"]]);
    expect(stepLabel(route[0]!)).toContain("no active rule covers this amount");
  });
  it("the fallback stands in when the only holder raised the request, and signs once", () => {
    const route = buildRoute(rules, people, { total: 600_000, offCatalogue: false, requesterId: "fh" });
    expect(route.map((s) => [s.position, s.approverId, s.standingInFor])).toEqual([["Managing Director", "md-new", "Finance head"]]);
  });
  it("tells 'your own request' apart from 'nobody holds the role'", () => {
    const noFallback = rules.map((r) => ({ ...r, fallback: null }));
    const own = buildRoute(noFallback, people, { total: 200_000, offCatalogue: false, requesterId: "fh" });
    expect(own[1]).toMatchObject({ position: "Finance head", approverId: null, gap: "own_request" });
    expect(gapMessage(own[1]!)).toMatch(/^You can't approve your own request\. Ask your administrator to add another Finance head/);
    const none = buildRoute(noFallback, people.filter((p) => p.id !== "fh"), { total: 200_000, offCatalogue: false, requesterId: "r" });
    expect(none[1]).toMatchObject({ gap: "nobody" });
    expect(gapMessage(none[1]!)).toBe("No Finance head is set up yet. Your administrator can invite one or change the rule.");
  });
  it("a company's only approver signs their own request; with a second approver nobody does", () => {
    const md = { id: "solo", name: "Solo Admin", title: "Managing Director", roles: ["admin", "approver", "finance", "requester"], active: true, delegateId: null };
    const clerk = { id: "clerk", name: "Clerk", title: "Clerk", roles: ["requester"], active: true, delegateId: null };
    expect(onlyApprover([md, clerk])?.id).toBe("solo");
    // Every default rule ends at the same one person, at any amount.
    for (const total of [2_200, 200_000, 900_000]) {
      const route = buildRoute(rules, [md, clerk], { total, offCatalogue: false, requesterId: "solo" });
      expect(route).toEqual([{ position: "Managing Director", approverId: "solo", approverName: "Solo Admin", status: "waiting", own: true }]);
      expect(stepLabel(route[0]!)).toContain("only approver");
    }
    // Someone else's request goes to them in the usual way, standing in for the missing Department head.
    const forClerk = buildRoute(rules, [md, clerk], { total: 2_200, offCatalogue: false, requesterId: "clerk" });
    expect(forClerk.map((s) => [s.approverId, s.standingInFor, s.own])).toEqual([["solo", "Department head", undefined]]);
    // A second approver exists: the rule against approving your own request holds again.
    const second = { id: "fin", name: "Fin", title: "Finance head", roles: ["approver"], active: true, delegateId: null };
    expect(onlyApprover([md, clerk, second])).toBeNull();
    const own = buildRoute(rules, [md, clerk, second], { total: 2_200, offCatalogue: false, requesterId: "solo" });
    expect(own[0]).toMatchObject({ approverId: null, gap: "nobody" });
    expect(own.some((s) => s.own)).toBe(false);
    // A deactivated second approver doesn't count: they can't sign anything.
    expect(onlyApprover([md, { ...second, active: false }])?.id).toBe("solo");
    // The settings page says so instead of warning that requests are stuck.
    const warnings = rules.flatMap((r) => ruleWarnings(r, [md, clerk]));
    expect(warnings.some((w) => w.blocking)).toBe(false);
    expect(warnings.some((w) => w.text === "Solo Admin is the only approver, so they approve their own requests until you invite another approver.")).toBe(true);
  });
  it("tells an administrator what to do, not whom to ask", () => {
    expect(gapMessage({ position: "Finance head", approverId: null, approverName: null, status: "waiting", gap: "nobody" }, true)).toBe("No Finance head is set up yet. Invite one or change the rule under Users and rules.");
    expect(gapMessage({ position: "Finance head", approverId: null, approverName: null, status: "waiting", gap: "own_request" }, true)).not.toContain("your administrator");
  });
  it("warns the admin when a rule has nobody who can approve", () => {
    const fhOnly = people.filter((p) => p.id !== "dh");
    const fhStep = { ...rules[2]!, steps: ["Finance head"] };
    expect(ruleWarnings(fhStep, fhOnly).length).toBe(0); // the MD (via delegate) covers the Finance head's own requests
    expect(ruleWarnings({ ...fhStep, fallback: null }, fhOnly).some((w) => w.blocking && w.text.startsWith("Fin Head is the only Finance head"))).toBe(true);
    expect(ruleWarnings({ ...rules[0]!, fallback: null }, fhOnly)[0]).toMatchObject({ blocking: true });
    expect(ruleWarnings(rules[0]!, fhOnly)[0]).toMatchObject({ blocking: false });
  });
});

describe("approving needs a verified second factor (§18.4 done-when)", () => {
  let orgId = "";
  const ids: Record<string, string> = {};
  beforeAll(async () => {
    delete process.env.ERP_BASE_URL;
    const stamp = Date.now();
    const org = await db.organisation.create({
      data: { name: "Test Org", kraPin: "P051234567X", status: "active", erpCompanyId: `co_test_${stamp}`, rules: { create: DEFAULT_RULES.map((r) => ({ ...r })) } },
    });
    orgId = org.id;
    for (const [key, title, roles] of [
      ["req", null, ["requester"]],
      ["dh", "Department head", ["approver", "requester"]],
      // Exercise separation of duties, outside the documented sole-approver exception.
      ["fh", "Finance head", ["approver"]],
    ] as const) {
      const u = await db.businessUser.create({ data: { organisationId: org.id, email: `${key}.${stamp}@test.example`, name: key, title, roles: [...roles], passwordHash: hashPassword("blue tractor in nyeri"), totpEnabledAt: key === "dh" ? new Date() : null } });
      ids[key] = u.id;
    }
  });
  afterAll(async () => {
    await db.purchaseRequest.deleteMany({ where: { organisationId: orgId } });
    await db.businessAddress.deleteMany({ where: { organisationId: orgId } });
    await db.businessUser.deleteMany({ where: { organisationId: orgId } });
    await db.approvalRule.deleteMany({ where: { organisationId: orgId } });
    await db.organisation.delete({ where: { id: orgId } });
    await db.$disconnect();
  });

  async function sessionFor(key: string, mfa: boolean): Promise<BizSession> {
    const user = await db.businessUser.findUniqueOrThrow({ where: { id: ids[key] }, include: { organisation: true } });
    return { id: `s-${key}`, userId: user.id, tokenHash: "x", mfaVerifiedAt: mfa ? new Date() : null, expiresAt: new Date(Date.now() + 3_600_000), revokedAt: null, createdAt: new Date(), user } as BizSession;
  }

  it("a requester's request routes to the department head; the head can't approve without MFA, can with it", async () => {
    const r = await createRequest(await sessionFor("req", false), { lines: [{ productId: "p-dell-p2422h", quantity: 2 }], costCentre: "ICT-01", deliverTo: "Head office", reason: "New desks" });
    expect(r.ok).toBe(true);
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId } });
    // Store prices: the monitor at its price on the store (no contract prices).
    expect(req.total).toBe(2 * 27_500);
    // Numbering is per organisation, so every organisation starts at PR-0401.
    expect(req.number).toBe("PR-0401");

    const noMfa = await decide(await sessionFor("dh", false), req.id, "approve");
    expect(noMfa).toMatchObject({ ok: false });
    expect((await db.purchaseRequest.findUniqueOrThrow({ where: { id: req.id } })).state).toBe("pending");

    const withMfa = await decide(await sessionFor("dh", true), req.id, "approve");
    expect(withMfa.ok).toBe(true);
    const done = await db.purchaseRequest.findUniqueOrThrow({ where: { id: req.id } });
    expect(done.state).toBe("ordered");
    expect(done.orderNumber).toMatch(/^DC-B-/);
  });

  it("with two approvers, requesters cannot approve and nobody approves their own request", async () => {
    const own = await createRequest(await sessionFor("dh", true), { lines: [{ productId: "p-logitech-m185", quantity: 1 }], costCentre: "ICT-01", deliverTo: "Head office", reason: "Spare" });
    // The only Department head is the requester, so no approver can be resolved.
    expect(own.ok).toBe(false);
    const r = await createRequest(await sessionFor("req", false), { lines: [{ productId: "p-logitech-m185", quantity: 1 }], costCentre: "ICT-01", deliverTo: "Head office", reason: "Dock" });
    expect(r.ok).toBe(true);
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId, state: "pending" } });
    expect(await decide(await sessionFor("req", true), req.id, "approve")).toMatchObject({ ok: false });
  });

  it("two requests submitted at once get different numbers", async () => {
    const input = { lines: [{ productId: "p-sleeve-14", quantity: 1 }], costCentre: "ICT-01", deliverTo: "Head office", reason: "Sleeve" };
    const [a, b] = await Promise.all([createRequest(await sessionFor("req", false), input), createRequest(await sessionFor("req", false), input)]);
    expect(a.ok && b.ok).toBe(true);
    expect(a.ok && b.ok && a.number !== b.number).toBe(true);
  });

  it("a company that wants VAT invoices gets 16% VAT on store prices, and the order carries it", async () => {
    await db.organisation.update({ where: { id: orgId }, data: { vatInvoices: true } });
    const r = await createRequest(await sessionFor("req", false), { lines: [{ productId: "p-dell-p2422h", quantity: 2 }], costCentre: "ICT-01", deliverTo: "Head office", reason: "Monitors with VAT" });
    await db.organisation.update({ where: { id: orgId }, data: { vatInvoices: false } });
    expect(r.ok).toBe(true);
    const req = await db.purchaseRequest.findFirstOrThrow({ where: { organisationId: orgId, reason: "Monitors with VAT" } });
    expect(req.vatAmount).toBe(8_800);
    expect(req.total).toBe(55_000 + 8_800);
  });
});
