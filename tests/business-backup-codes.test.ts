import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { BACKUP_CODE_COUNT, issueBackupCodes, newBackupCode, normaliseBackupCode, redeemBackupCode } from "@/lib/business/backup-codes";
import { hashPassword } from "@/lib/business/crypto";
import { db } from "@/lib/db";

/** Lost phone: ten one-time codes stand in for the authenticator. */
const stamp = Date.now().toString();
let orgId = "";

afterAll(async () => {
  await db.businessUser.deleteMany({ where: { organisationId: orgId } });
  if (orgId) await db.organisation.delete({ where: { id: orgId } });
  await db.$disconnect();
});

describe("authenticator backup codes", () => {
  it("look like ABCDE-23456 and forgive case, spaces and dashes", () => {
    expect(newBackupCode()).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
    expect(normaliseBackupCode(" abcde 23456 ")).toBe("ABCDE23456");
  });

  it("each works once, are kept only as hashes, and new ones replace the old", async () => {
    const org = await db.organisation.create({ data: { name: "Backup Ltd", kraPin: `P${stamp.slice(-9)}B`, status: "active" } });
    orgId = org.id;
    const u = await db.businessUser.create({ data: { organisationId: org.id, email: `b.${stamp}@backup.example`, name: "B", roles: ["approver"], passwordHash: hashPassword("blue tractor in nyeri"), totpEnabledAt: new Date() } });
    const codes = await issueBackupCodes(u.id);
    expect(codes).toHaveLength(BACKUP_CODE_COUNT);
    const stored = (await db.businessUser.findUniqueOrThrow({ where: { id: u.id } })).backupCodes;
    expect(stored.some((h) => codes.some((c) => h.includes(normaliseBackupCode(c))))).toBe(false);

    expect(await redeemBackupCode(u.id, codes[0]!.toLowerCase())).toBe(BACKUP_CODE_COUNT - 1);
    expect(await redeemBackupCode(u.id, codes[0]!)).toBeNull();
    expect(await redeemBackupCode(u.id, "ZZZZZ-ZZZZZ")).toBeNull();
    // Two at once: only one gets in.
    const both = await Promise.all([redeemBackupCode(u.id, codes[1]!), redeemBackupCode(u.id, codes[1]!)]);
    expect(both.filter((x) => x !== null)).toEqual([BACKUP_CODE_COUNT - 2]);

    const fresh = await issueBackupCodes(u.id);
    expect(await redeemBackupCode(u.id, codes[2]!)).toBeNull();
    expect(await redeemBackupCode(u.id, fresh[0]!)).toBe(BACKUP_CODE_COUNT - 1);
  });
});
