import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
const sms: { to: string; text: string }[] = [];
vi.mock("@/lib/sms", () => ({ sendSms: async (to: string, text: string) => void sms.push({ to, text }), smsConfigured: () => false, devLastCode: () => undefined }));

import { applyToBeAgent, myApplication, notifyApplicationStatus, payoutToken, payoutTokenValid } from "@/lib/agent-apply";
import { requestCode, verifyCode } from "@/lib/auth/otp";
import { db } from "@/lib/db";
import { mockAdvanceApplication } from "@/lib/erp/agent-applications";
import { listRepairs, mockAdvanceRepair, mockBookRepair, mockPortalToken, needsAttention, portalLinkFor, verifyMockPortalToken } from "@/lib/erp/repairs";
import { mockStaffReply } from "@/lib/erp/support";
import { resolvePrefs } from "@/lib/messages";
import { safeReturnPath } from "@/lib/site";
import { answerTicket, myTicket, myTickets, notifyReply, raiseTicket } from "@/lib/support";

describe("repairs (A1.16, A3.9)", () => {
  beforeAll(() => {
    delete process.env.ERP_BASE_URL;
  });

  it("a signed portal link identifies the customer, and can't be forged or reused late", () => {
    const t = mockPortalToken("+254711000001");
    expect(verifyMockPortalToken(t)).toBe("+254711000001");
    const [phone, exp, sig] = Buffer.from(t, "base64url").toString().split(".");
    expect(verifyMockPortalToken(Buffer.from(`+254711000002.${exp}.${sig}`).toString("base64url"))).toBeNull();
    expect(verifyMockPortalToken(Buffer.from(`${phone}.${exp}.${"0".repeat(64)}`).toString("base64url"))).toBeNull();
    expect(verifyMockPortalToken(mockPortalToken("+254711000001", Date.now() - 3_600_000))).toBeNull();
  });

  it("lists only the customer's own repairs; a quote or a finished repair needs them", async () => {
    const mine = mockBookRepair("+254711000101", "Lenovo ThinkPad T480", "No power");
    mockBookRepair("+254711000102", "HP EliteBook", "Cracked screen");
    let list = await listRepairs("+254711000101");
    expect(list.map((r) => r.number)).toEqual([mine.number]);
    expect(needsAttention(list[0]!)).toBe(false);
    mockAdvanceRepair(mine.number, "diagnose");
    list = await listRepairs("+254711000101");
    expect(list[0]).toMatchObject({ state: "quote_ready", quote: 6500 });
    expect(needsAttention(list[0]!)).toBe(true);
    mockAdvanceRepair(mine.number, "approve");
    expect(needsAttention((await listRepairs("+254711000101"))[0]!)).toBe(false);
  });

  it("portal links go to the repair, carry the customer only when known, and come back to the account", async () => {
    const withPhone = new URL(await portalLinkFor({ kind: "repair", ref: "REP-2026-00124", customerPhone: "+254711000101", returnPath: "/account/repairs" }), "http://x");
    expect(withPhone.pathname).toBe("/erp-portal/repair/REP-2026-00124");
    expect(verifyMockPortalToken(withPhone.searchParams.get("t") ?? undefined)).toBe("+254711000101");
    expect(withPhone.searchParams.get("back")).toBe("/account/repairs");
    const anonymous = new URL(await portalLinkFor({ kind: "repair_new", returnPath: "/repairs" }), "http://x");
    expect(anonymous.searchParams.get("t")).toBeNull();
  });

  it("return paths stay on this site", () => {
    expect(safeReturnPath("/account/repairs", "/x")).toBe("/account/repairs");
    for (const bad of ["//evil.example", "https://evil.example", "/\\evil", "javascript:alert(1)", " /a", undefined]) expect(safeReturnPath(bad, "/x")).toBe("/x");
  });
});

describe("with the database", () => {
  const stamp = String(Date.now());
  const phone = `+2547${stamp.slice(-8)}`;
  let customer = { id: "", phone, firstName: "Achieng" as string | null, lastName: "Otieno" as string | null };
  let other = { id: "", phone: `+2541${stamp.slice(-8)}`, firstName: "Mutiso" as string | null, lastName: null as string | null };
  beforeAll(async () => {
    delete process.env.ERP_BASE_URL;
    customer = { ...customer, id: (await db.customer.create({ data: { phone, firstName: "Achieng", lastName: "Otieno" } })).id };
    other = { ...other, id: (await db.customer.create({ data: { phone: other.phone, firstName: "Mutiso" } })).id };
  });
  afterAll(async () => {
    for (const c of [customer.id, other.id]) {
      await db.supportTicket.deleteMany({ where: { customerId: c } });
      await db.agentApplication.deleteMany({ where: { customerId: c } });
      await db.upload.deleteMany({ where: { customerId: c } });
      await db.customer.delete({ where: { id: c } }).catch(() => {});
    }
    await db.otpCode.deleteMany({ where: { phone: { in: [phone, other.phone, "+254733000999"] } } });
  });

  it("support: a request is checked, raised in the helpdesk, and only its owner can read or answer it", async () => {
    expect(await raiseTicket(customer, { topic: "nope", subject: "", body: "short" })).toMatchObject({ ok: false, errors: { topic: expect.any(String), subject: expect.any(String), body: expect.any(String) } });
    const r = await raiseTicket(customer, { topic: "delivery", subject: "Arrived late", body: "The courier came two days after the date I was given." });
    expect(r.ok).toBe(true);
    const id = (r as { ticketId: string }).ticketId;
    expect((await myTickets(phone)).map((t) => t.ticketId)).toContain(id);
    expect(await myTicket(other.phone, id)).toBeNull();
    expect(await answerTicket(other.phone, id, "Let me in")).toMatchObject({ ok: false });
    expect(await answerTicket(phone, id, "Any news?")).toEqual({ ok: true });
    expect((await myTicket(phone, id))!.messages.map((m) => m.from)).toEqual(["customer", "customer"]);
  });

  it("support: a reply is texted unless switched off; a closed request takes no more replies", async () => {
    const r = (await raiseTicket(customer, { topic: "billing", subject: "KRA PIN", body: "Please add my KRA PIN to the invoice." })) as { ticketId: string };
    sms.length = 0;
    mockStaffReply(r.ticketId);
    expect(await notifyReply(r.ticketId)).toBe(true);
    expect(sms[0]).toMatchObject({ to: phone, text: expect.stringContaining("/account/support?t=") });
    await db.customer.update({ where: { id: customer.id }, data: { messagePrefs: { support: [] } } });
    sms.length = 0;
    await notifyReply(r.ticketId);
    expect(sms).toHaveLength(0);
    expect(resolvePrefs({}, false).support).toEqual(["sms", "whatsapp", "email"]);
    mockStaffReply(r.ticketId, true);
    expect(await answerTicket(phone, r.ticketId, "Thanks")).toMatchObject({ ok: false, error: expect.stringContaining("closed") });
  });

  it("payout check codes can't sign anyone in, and sign-in codes can't confirm a payout number", async () => {
    await requestCode("+254733000999", null, "PAYOUT_NUMBER");
    const code = sms.at(-1)!.text.slice(0, 6);
    expect(sms.at(-1)!.text).toContain("payouts");
    expect((await verifyCode("+254733000999", code)).ok).toBe(false);
    expect((await verifyCode("+254733000999", code, "PAYOUT_NUMBER")).ok).toBe(true);
    await requestCode("+254733000999", null);
    const signIn = sms.at(-1)!.text.slice(0, 6);
    expect((await verifyCode("+254733000999", signIn, "PAYOUT_NUMBER")).ok).toBe(false);
  });

  it("payout proof is tied to the customer and the number, and expires", () => {
    const t = payoutToken(customer.id, "+254733000999");
    expect(payoutTokenValid(t, customer.id, "+254733000999")).toBe(true);
    expect(payoutTokenValid(t, other.id, "+254733000999")).toBe(false);
    expect(payoutTokenValid(t, customer.id, "+254733000998")).toBe(false);
    expect(payoutTokenValid(payoutToken(customer.id, "+254733000999", Date.now() - 3_600_000), customer.id, "+254733000999")).toBe(false);
  });

  it("agent application: documents must be the applicant's own; payouts only to a proved number; one at a time", async () => {
    let n = 0;
    // Each upload a different picture, as real ones are.
    const up = async (who: string, purpose: string, bytes = Buffer.from([0xff, 0xd8, 0xff, ++n])) => (await db.upload.create({ data: { customerId: who, contentType: "image/jpeg", bytes, size: bytes.length, purpose } })).id;
    const base = {
      shopName: "Mwiki Mobile & Accessories",
      location: "Mwiki Rd, Kasarani",
      hours: "Mon–Sat 8:00–20:00",
      shopType: "phones",
      shopPhoto: await up(customer.id, "agent_shop"),
      ownerName: "Achieng Otieno",
      idNumber: "28456791",
      kraPinNumber: "a012 345 678z",
      email: "",
      idFront: await up(customer.id, "agent_kyc"),
      idBack: await up(customer.id, "agent_kyc"),
      kraPin: await up(customer.id, "agent_kyc"),
      // Someone else's upload can't be used.
      permit: await up(other.id, "agent_kyc"),
      payoutPhone: "0733 000 999",
      payoutToken: "",
      accept: true,
    };
    const first = await applyToBeAgent(customer, base);
    expect(first).toMatchObject({ ok: false, errors: { permit: expect.any(String), payoutPhone: expect.any(String) } });
    // A KRA PIN that isn't one, an ID that's a plain run, and the same photo for both sides of the ID are refused.
    const same = Buffer.from([0xff, 0xd8, 0xff, 0x42]);
    const sameFile = { idFront: await up(customer.id, "agent_kyc", same), idBack: await up(customer.id, "agent_kyc", same) };
    const bad = await applyToBeAgent(customer, { ...base, ...sameFile, kraPinNumber: "12345", idNumber: "12345678" });
    expect(bad).toMatchObject({ ok: false, errors: { kraPinNumber: expect.any(String), idNumber: expect.any(String), idBack: expect.stringContaining("same file") } });
    expect(bad.ok === false && bad.errors.idFront).toBeFalsy();
    const ok = await applyToBeAgent(customer, { ...base, permit: await up(customer.id, "agent_kyc"), payoutToken: payoutToken(customer.id, "+254733000999") });
    expect(ok).toMatchObject({ ok: true, number: expect.stringMatching(/^XA-/) });
    expect(sms.at(-1)).toMatchObject({ to: phone, text: expect.stringContaining("received") });
    // Own sign-in number needs no code, but a second application is refused while the first is open.
    expect(await applyToBeAgent(customer, { ...base, permit: await up(customer.id, "agent_kyc"), payoutPhone: phone })).toMatchObject({ ok: false, errors: { form: expect.stringContaining("already applied") } });
    const ref = (await db.agentApplication.findFirst({ where: { customerId: customer.id } }))!;
    const next = mockAdvanceApplication(ref.erpApplicationId)!;
    expect(next.state).toBe("documents_checked");
    await notifyApplicationStatus(ref.erpApplicationId, next.state);
    expect(sms.at(-1)!.text).toContain("documents");
    expect((await myApplication(customer.id))!.status!.state).toBe("documents_checked");
    // Another person can't apply with the same ID number.
    const theirs = { ...base, shopPhoto: await up(other.id, "agent_shop"), idFront: await up(other.id, "agent_kyc"), idBack: await up(other.id, "agent_kyc"), kraPin: await up(other.id, "agent_kyc"), permit: await up(other.id, "agent_kyc"), payoutPhone: other.phone };
    expect(await applyToBeAgent(other, theirs)).toMatchObject({ ok: false, errors: { idNumber: expect.stringContaining("already on another application") } });
  });
});
