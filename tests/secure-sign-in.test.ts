import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getAgentForCustomer } from "@/lib/agents";
import { codeProblem, requestEmailCode, verifyEmailCode } from "@/lib/auth/email-codes";
import { requestCode, verifyCode } from "@/lib/auth/otp";
import { passkeyLabel } from "@/lib/auth/passkeys";
import { applyStaffPhoneMove, changePhone, factorsOf, linkFor, lockFromLink, recentlyVerified, securityLink, unlockOnStrongSignIn } from "@/lib/auth/security";
import { hashToken } from "@/lib/auth/tokens";
import { DEFAULT_RULES } from "@/lib/business/routing";
import { hashPassword, verifyPassword } from "@/lib/business/crypto";
import { requestPasswordReset, resetWithCode } from "@/lib/business/passwords";
import { db } from "@/lib/db";
import { devLastEmailCode, maskEmail, normaliseEmail } from "@/lib/email";
import { devLastCode } from "@/lib/sms";

const stamp = String(Date.now()).slice(-7);
/** A fresh Kenyan number per test run: +2547 + 8 digits. */
const num = (n: number) => `+2547${String(n)}${stamp}`.slice(0, 13);
const MOCK_AGENT_PHONE = "+254700000901";

const created: string[] = [];
async function customer(phone: string, data: Record<string, unknown> = {}) {
  await db.customer.deleteMany({ where: { phone } });
  const c = await db.customer.create({ data: { phone, firstName: "Jane", ...data } });
  created.push(c.id);
  return c as typeof c & { phone: string };
}
async function session(customerId: string, extra: Record<string, unknown> = {}) {
  return db.session.create({ data: { customerId, tokenHash: hashToken(`t-${Math.random()}`), expiresAt: new Date(Date.now() + 86_400_000), ...extra } });
}

afterAll(async () => {
  await db.customer.deleteMany({ where: { id: { in: created } } });
});

describe("small helpers", () => {
  it("cleans and masks email addresses", () => {
    expect(normaliseEmail("  Jane@Example.COM ")).toBe("jane@example.com");
    expect(normaliseEmail("not an email")).toBeNull();
    expect(maskEmail("jane@example.com")).toBe("ja•••@example.com");
  });

  it("names passkeys after the device that made them", () => {
    expect(passkeyLabel("Mozilla/5.0 (Linux; Android 14; SM-A146P)")).toBe("Android phone");
    expect(passkeyLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("iPhone");
    expect(passkeyLabel(null)).toBe("This device");
  });

  it("counts proof as fresh for 10 minutes", () => {
    expect(recentlyVerified({ reauthAt: new Date() })).toBe(true);
    expect(recentlyVerified({ reauthAt: new Date(Date.now() - 11 * 60_000) })).toBe(false);
    expect(recentlyVerified({ reauthAt: null })).toBe(false);
  });
});

describe("email codes", () => {
  const email = `codes.${stamp}@example.com`;

  it("work once, and say how many tries are left", async () => {
    expect((await requestEmailCode(email, null, "SIGN_IN")).ok).toBe(true);
    const code = devLastEmailCode(email)!;
    expect(code).toMatch(/^\d{6}$/);
    const wrong = await verifyEmailCode(email, code === "000000" ? "111111" : "000000", "SIGN_IN");
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(codeProblem(wrong)).toBe("That code isn't right. 4 tries left.");
    // A code for another purpose doesn't count.
    expect((await verifyEmailCode(email, code, "REAUTH")).ok).toBe(false);
    expect((await verifyEmailCode(email, code, "SIGN_IN")).ok).toBe(true);
    expect((await verifyEmailCode(email, code, "SIGN_IN")).ok).toBe(false);
  });

  it("are limited to 3 per address in 15 minutes", async () => {
    const e = `limit.${stamp}@example.com`;
    for (let i = 0; i < 3; i++) expect((await requestEmailCode(e, null, "VERIFY")).ok).toBe(true);
    expect((await requestEmailCode(e, null, "VERIFY")).ok).toBe(false);
  });
});

describe("which proof counts", () => {
  it("lets an SMS code prove it's you only while the account has no passkey and no confirmed email", async () => {
    const c = await customer(num(1));
    expect(await factorsOf(c)).toEqual({ passkeys: 0, email: null, smsAllowed: true });
    const withEmail = await db.customer.update({ where: { id: c.id }, data: { email: `f.${stamp}@example.com`, emailVerifiedAt: new Date() } });
    expect(await factorsOf(withEmail)).toEqual({ passkeys: 0, email: `f.${stamp}@example.com`, smsAllowed: false });
    // An email that was typed but never confirmed doesn't count.
    const unconfirmed = await db.customer.update({ where: { id: c.id }, data: { emailVerifiedAt: null } });
    expect((await factorsOf(unconfirmed)).smsAllowed).toBe(true);
  });
});

describe("changing the phone number", () => {
  it("moves the account, keeps its history, signs out other devices and stops old codes", async () => {
    const oldPhone = num(2);
    const newPhone = num(3);
    await db.customer.deleteMany({ where: { phone: newPhone } });
    const c = await customer(oldPhone);
    const here = await session(c.id);
    const other = await session(c.id);
    await requestCode(oldPhone, null, "SIGN_IN");
    const oldCode = devLastCode(oldPhone)!;

    const r = await changePhone({ customerId: c.id, newPhone, by: "self", keepSessionId: here.id });
    expect(r).toEqual({ ok: true });
    const after = await db.customer.findUniqueOrThrow({ where: { id: c.id } });
    expect(after.phone).toBe(newPhone);
    expect(await db.phoneChange.findFirst({ where: { customerId: c.id } })).toMatchObject({ oldPhone, newPhone, by: "self", erpSynced: true });
    expect((await db.session.findUniqueOrThrow({ where: { id: here.id } })).revokedAt).toBeNull();
    expect((await db.session.findUniqueOrThrow({ where: { id: other.id } })).revokedAt).not.toBeNull();
    expect((await verifyCode(oldPhone, oldCode)).ok).toBe(false);
    // The old number got a "Not you?" link.
    expect(await db.securityLink.count({ where: { customerId: c.id, kind: "phone_changed" } })).toBe(1);
  });

  it("takes over an empty account on the new number, but never one with orders or details", async () => {
    const a = await customer(num(4));
    const empty = await customer(num(5));
    expect(await changePhone({ customerId: a.id, newPhone: empty.phone, by: "self" })).toEqual({ ok: true });
    expect(await db.customer.findUnique({ where: { id: empty.id } })).toBeNull();

    const b = await customer(num(6));
    const busy = await customer(num(7));
    await db.address.create({ data: { customerId: busy.id, recipient: "Busy", phone: busy.phone, county: "Nairobi", town: "Westlands", street: "Ring Rd" } });
    const r = await changePhone({ customerId: b.id, newPhone: busy.phone, by: "self" });
    expect(r.ok).toBe(false);
    expect((await db.customer.findUniqueOrThrow({ where: { id: b.id } })).phone).toBe(b.phone);
  });

  it("follows a staff move from the ERP after an ID check, and unlocks the account", async () => {
    const c = await customer(num(8), { lockedAt: new Date() });
    const newPhone = num(9);
    await db.customer.deleteMany({ where: { phone: newPhone } });
    expect(await applyStaffPhoneMove({ oldPhone: c.phone, newPhone, staffName: "Mary at Moi Avenue", agentId: null })).toBe(true);
    const after = await db.customer.findUniqueOrThrow({ where: { id: c.id } });
    expect(after.phone).toBe(newPhone);
    expect(after.lockedAt).toBeNull();
    expect(await db.phoneChange.findFirst({ where: { customerId: c.id } })).toMatchObject({ by: "staff", staffName: "Mary at Moi Avenue" });
    // Staff moves follow a lost phone: no "Not you?" link goes to the old SIM.
    expect(await db.securityLink.count({ where: { customerId: c.id } })).toBe(0);
    // A number with no store account is fine: nothing to move.
    expect(await applyStaffPhoneMove({ oldPhone: num(10), newPhone: num(11), staffName: null, agentId: null })).toBe(true);
  });
});

describe('"Not you?"', () => {
  it("locks the account: everyone signed out, recent passkeys and a new email taken off", async () => {
    const c = await customer(num(12), { email: `lock.${stamp}@example.com`, emailVerifiedAt: new Date() });
    const s = await session(c.id);
    const old = await db.passkey.create({ data: { customerId: c.id, credentialId: `old-${stamp}`, publicKey: Buffer.from("k"), label: "iPhone", createdAt: new Date(Date.now() - 30 * 86_400_000) } });
    await db.passkey.create({ data: { customerId: c.id, credentialId: `new-${stamp}`, publicKey: Buffer.from("k"), label: "Android phone" } });
    const url = await securityLink(c.id, "phone_changed");
    const token = url.split("/lock/")[1]!;
    expect((await linkFor(token))?.kind).toBe("phone_changed");

    expect(await lockFromLink(token)).toBe(true);
    const after = await db.customer.findUniqueOrThrow({ where: { id: c.id } });
    expect(after.lockedAt).not.toBeNull();
    expect(after.emailVerifiedAt).toBeNull();
    expect((await db.session.findUniqueOrThrow({ where: { id: s.id } })).revokedAt).not.toBeNull();
    expect((await db.passkey.findMany({ where: { customerId: c.id } })).map((p) => p.id)).toEqual([old.id]);
    // Used once.
    expect(await lockFromLink(token)).toBe(false);

    await unlockOnStrongSignIn(after);
    expect((await db.customer.findUniqueOrThrow({ where: { id: c.id } })).lockedAt).toBeNull();
  });
});

describe("Deed Xpress agents", () => {
  let agentAccount = "";
  beforeAll(async () => {
    await db.customer.updateMany({ where: { erpAgentId: "agent-sample-a" }, data: { erpAgentId: null } });
  });
  afterAll(async () => {
    await db.customer.updateMany({ where: { erpAgentId: "agent-sample-a" }, data: { erpAgentId: null } });
  });

  it("are found by phone the first time, then by their ERP agent id, so a new number keeps the point", async () => {
    await db.customer.deleteMany({ where: { phone: MOCK_AGENT_PHONE } });
    const c = await customer(MOCK_AGENT_PHONE);
    agentAccount = c.id;
    expect((await getAgentForCustomer(c))?.agentId).toBe("agent-sample-a");
    const bound = await db.customer.findUniqueOrThrow({ where: { id: c.id } });
    expect(bound.erpAgentId).toBe("agent-sample-a");

    const newPhone = num(13);
    await db.customer.deleteMany({ where: { phone: newPhone } });
    expect((await changePhone({ customerId: c.id, newPhone, by: "self" })).ok).toBe(true);
    const moved = await db.customer.findUniqueOrThrow({ where: { id: c.id } });
    expect((await getAgentForCustomer(moved as typeof moved & { phone: string }))?.agentId).toBe("agent-sample-a");
  });

  it("never open for whoever gets the agent's old SIM", async () => {
    const recycled = await customer(MOCK_AGENT_PHONE);
    expect(recycled.id).not.toBe(agentAccount);
    expect(await getAgentForCustomer(recycled)).toBeNull();
    expect((await db.customer.findUniqueOrThrow({ where: { id: recycled.id } })).erpAgentId).toBeNull();
  });
});

describe("Deed Business password resets", () => {
  let userId = "";
  const email = `reset.${stamp}@acme-reset.example`;
  beforeAll(async () => {
    const org = await db.organisation.create({ data: { name: "Reset Ltd", kraPin: `P${stamp.padStart(9, "0").slice(-9)}R`, status: "active", rules: { create: DEFAULT_RULES.map((r) => ({ ...r })) } } });
    const u = await db.businessUser.create({ data: { organisationId: org.id, email, name: "Reset User", roles: ["requester"], passwordHash: hashPassword("old password here") } });
    userId = u.id;
  });
  afterAll(async () => {
    const u = await db.businessUser.findUnique({ where: { id: userId } });
    if (u) {
      await db.businessUser.delete({ where: { id: userId } });
      await db.approvalRule.deleteMany({ where: { organisationId: u.organisationId } });
      await db.organisation.delete({ where: { id: u.organisationId } });
    }
  });

  it("go by email even with no phone on the account", async () => {
    await requestPasswordReset(email, null);
    const code = devLastEmailCode(email)!;
    expect(code).toMatch(/^\d{6}$/);
    const r = await resetWithCode(email, code, "a brand new long phrase");
    expect(r).toEqual({ ok: true, userId });
    expect(verifyPassword("a brand new long phrase", (await db.businessUser.findUniqueOrThrow({ where: { id: userId } })).passwordHash)).toBe(true);
  });
});
