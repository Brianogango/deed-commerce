import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { sendSms } = vi.hoisted(() => ({ sendSms: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/sms", () => ({ sendSms, smsConfigured: () => false }));

import { POST } from "@/app/api/webhooks/erp/route";
import { hashPassword } from "@/lib/business/crypto";
import { db } from "@/lib/db";
import { SIGNATURE_HEADER, signatureHeader } from "@/lib/erp/signature";

/**
 * Authenticator not working and no backup codes: Deed checks it's them and
 * resets it from the ERP (Business accounts). The ERP sends
 * business.user_mfa_reset; the person signs in with their password next and
 * sets up a new authenticator.
 */
const SECRET = "mfa-reset-secret";
const stamp = Date.now().toString();
const erpCompanyId = `erp-co-${stamp}`;
const orgIds: string[] = [];

function call(event: unknown) {
  const body = JSON.stringify(event);
  return POST(new Request("http://localhost/api/webhooks/erp", { method: "POST", body, headers: { [SIGNATURE_HEADER]: signatureHeader(SECRET, Math.floor(Date.now() / 1000), body) } }));
}

async function seed() {
  const org = await db.organisation.create({ data: { name: "Naya Ltd", kraPin: `P${stamp.slice(-9)}N`, status: "active", erpCompanyId } });
  const other = await db.organisation.create({ data: { name: "Other Ltd", kraPin: `P${stamp.slice(-9)}O`, status: "active" } });
  orgIds.push(org.id, other.id);
  const base = { roles: ["admin"], passwordHash: hashPassword("blue tractor in nyeri"), totpSecretEnc: "enc", totpEnabledAt: new Date(), backupCodes: ["h1"], backupCodesAt: new Date() };
  const user = await db.businessUser.create({ data: { ...base, organisationId: org.id, email: `md.${stamp}@naya.example`, name: "Brian", phone: "+254700000001" } });
  const outsider = await db.businessUser.create({ data: { ...base, organisationId: other.id, email: `x.${stamp}@other.example`, name: "X" } });
  const session = await db.businessSession.create({ data: { userId: user.id, tokenHash: `t-${stamp}-${Math.random()}`, expiresAt: new Date(Date.now() + 3600_000) } });
  return { user, outsider, session };
}

let seeded: Awaited<ReturnType<typeof seed>>;
beforeAll(async () => {
  seeded = await seed();
});

beforeEach(() => {
  process.env.ERP_WEBHOOK_SECRET = SECRET;
  sendSms.mockClear();
});

afterAll(async () => {
  await db.businessSession.deleteMany({ where: { user: { organisationId: { in: orgIds } } } });
  await db.businessUser.deleteMany({ where: { organisationId: { in: orgIds } } });
  await db.organisation.deleteMany({ where: { id: { in: orgIds } } });
  await db.$disconnect();
});

describe("Deed resets a portal user's authenticator from the ERP", () => {
  it("clears the authenticator and backup codes, signs them out and texts them", async () => {
    const { user, session } = seeded;
    const res = await call({ id: `evt_mfa_${stamp}_1`, type: "business.user_mfa_reset", data: { company_id: erpCompanyId, email: user.email.toUpperCase(), name: "Brian", by: "Deed" } });
    expect(res.status).toBe(200);
    const after = await db.businessUser.findUniqueOrThrow({ where: { id: user.id } });
    expect(after).toMatchObject({ totpSecretEnc: null, totpEnabledAt: null, backupCodes: [], backupCodesAt: null });
    expect((await db.businessSession.findUniqueOrThrow({ where: { id: session.id } })).revokedAt).not.toBeNull();
    expect(sendSms).toHaveBeenCalledWith("+254700000001", expect.stringContaining("reset your authenticator"));
  });

  it("never touches a user of another company with the same email domain or a made-up company", async () => {
    const { outsider } = seeded;
    const res = await call({ id: `evt_mfa_${stamp}_2`, type: "business.user_mfa_reset", data: { company_id: erpCompanyId, email: outsider.email } });
    expect(res.status).toBe(200);
    const res2 = await call({ id: `evt_mfa_${stamp}_3`, type: "business.user_mfa_reset", data: { company_id: "erp-unknown", email: outsider.email } });
    expect(res2.status).toBe(200);
    expect((await db.businessUser.findUniqueOrThrow({ where: { id: outsider.id } })).totpEnabledAt).not.toBeNull();
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("answers 200 even when nothing matches, so later ERP events aren't held up, and applies once", async () => {
    const body = { id: `evt_mfa_${stamp}_4`, type: "business.user_mfa_reset", data: { company_id: erpCompanyId, email: "nobody@naya.example" } };
    expect((await call(body)).status).toBe(200);
    expect(await (await call(body)).json()).toEqual({ ok: true, applied: "duplicate" });
    expect((await call({ id: `evt_mfa_${stamp}_5`, type: "business.user_mfa_reset", data: {} })).status).toBe(200);
  });
});
