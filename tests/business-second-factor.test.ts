import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/** One browser's cookies, shared by the mocked next/headers. */
const jar = new Map<string, string>();

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (o: string | { name: string }) => void jar.delete(typeof o === "string" ? o : o.name),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { confirmTotpSetup, signInBusiness, verifyBackupCode, verifySecondFactor } from "@/app/b/auth-actions";
import { hashToken, newToken } from "@/lib/auth/tokens";
import { encryptSecret, hashPassword, newTotpSecret, totpCode } from "@/lib/business/crypto";
import { BIZ_COOKIE } from "@/lib/business/session";
import { db } from "@/lib/db";

/** Someone who has an approver's password but not their phone. */
const stamp = Date.now().toString();
let orgId = "";
const realSecret = newTotpSecret();

afterAll(async () => {
  await db.businessSession.deleteMany({ where: { user: { organisationId: orgId } } });
  await db.businessUser.deleteMany({ where: { organisationId: orgId } });
  if (orgId) await db.organisation.delete({ where: { id: orgId } });
  await db.$disconnect();
});

async function approverHalfSignedIn(tag: string) {
  if (!orgId) orgId = (await db.organisation.create({ data: { name: "Second Factor Ltd", kraPin: `P${stamp.slice(-9)}S`, status: "active" } })).id;
  const user = await db.businessUser.create({
    data: { organisationId: orgId, email: `${tag}.${stamp}@mfa.example`, name: "Approver", roles: ["approver"], passwordHash: hashPassword("blue tractor in nyeri"), totpSecretEnc: encryptSecret(realSecret), totpEnabledAt: new Date() },
  });
  const token = newToken();
  const session = await db.businessSession.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 3_600_000) } });
  jar.set(BIZ_COOKIE, token);
  return { user, session };
}

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

const wrong = (secret: string) => String((Number(totpCode(secret)) + 500_000) % 1_000_000).padStart(6, "0");

beforeEach(() => jar.clear());

describe("the authenticator step can't be skipped or guessed", () => {
  it("an authenticator already on can't be swapped for the caller's own", async () => {
    const { user, session } = await approverHalfSignedIn("swap");
    const mine = newTotpSecret();
    await expect(confirmTotpSetup({}, form({ secret: mine, code: totpCode(mine), next: "/b" }))).rejects.toThrow("REDIRECT /b/security/verify");
    const after = await db.businessUser.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.totpSecretEnc).toBe(user.totpSecretEnc);
    expect((await db.businessSession.findUniqueOrThrow({ where: { id: session.id } })).mfaVerifiedAt).toBeNull();
  });

  it("five wrong codes lock the account and end the half-signed-in session", async () => {
    const { user, session } = await approverHalfSignedIn("guess");
    for (let i = 0; i < 4; i++) expect(await verifySecondFactor({}, form({ code: wrong(realSecret), next: "/b" }))).toMatchObject({ error: expect.stringContaining("didn't match") });
    await expect(verifySecondFactor({}, form({ code: wrong(realSecret), next: "/b" }))).rejects.toThrow("REDIRECT /b/sign-in?locked=1");
    expect((await db.businessSession.findUniqueOrThrow({ where: { id: session.id } })).revokedAt).not.toBeNull();
    expect((await db.businessUser.findUniqueOrThrow({ where: { id: user.id } })).lockedUntil!.getTime()).toBeGreaterThan(Date.now());
  });

  it("wrong backup codes count too, and the right code still works before the limit", async () => {
    const { user, session } = await approverHalfSignedIn("backup");
    expect(await verifyBackupCode({}, form({ backupCode: "ZZZZZ-ZZZZZ", next: "/b" }))).toMatchObject({ error: expect.any(String) });
    expect((await db.businessUser.findUniqueOrThrow({ where: { id: user.id } })).failedLogins).toBe(1);
    await expect(verifySecondFactor({}, form({ code: totpCode(realSecret), next: "/b" }))).rejects.toThrow("REDIRECT /b");
    expect((await db.businessSession.findUniqueOrThrow({ where: { id: session.id } })).mfaVerifiedAt).not.toBeNull();
    expect((await db.businessUser.findUniqueOrThrow({ where: { id: user.id } })).failedLogins).toBe(0);
  });
});

describe("wrong passwords", () => {
  it("one connection gets 5 tries at an account; the account itself isn't locked by them", async () => {
    const { user } = await approverHalfSignedIn("pw");
    jar.clear();
    for (let i = 0; i < 5; i++) expect(await signInBusiness({}, form({ email: user.email, password: "wrong horse battery", next: "/b" }))).toMatchObject({ error: "That email and password don't match." });
    // The sixth try from here waits, even with the right password.
    expect(await signInBusiness({}, form({ email: user.email, password: "blue tractor in nyeri", next: "/b" }))).toMatchObject({ error: expect.stringContaining("Too many tries from this connection") });
    const after = await db.businessUser.findUniqueOrThrow({ where: { id: user.id } });
    expect(after.failedLogins).toBe(5);
    expect(after.lockedUntil).toBeNull();
  });
});
