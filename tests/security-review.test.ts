import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { allowMessage } from "@/lib/ai/limits";
import { accountForVerifiedEmail } from "@/lib/auth/accounts";
import { clientIp, safeNext } from "@/lib/auth/request";
import { joinPhoneAccount } from "@/lib/auth/security";
import { RECYCLED_AFTER_MS, sinceSignIn } from "@/lib/auth/session";
import { db } from "@/lib/db";

/** Fixes from the store and ERP link security review (Dec 2026). */

describe("joining an email or Google account to a phone account", () => {
  const made: string[] = [];
  const stamp = Date.now();
  let n = 0;
  const phone = () => `+2547${String(stamp + n++).slice(-8)}`;
  afterAll(async () => {
    await db.customer.deleteMany({ where: { id: { in: made } } });
  });

  /** A phone account with history (an address), plus a fresh Google account that wants to join it. */
  async function pair(data: Record<string, unknown> = {}) {
    const p = phone();
    const to = await db.customer.create({ data: { phone: p, firstName: "Owner", lastActiveAt: new Date(), ...data } });
    made.push(to.id);
    await db.address.create({ data: { customerId: to.id, recipient: "O", phone: p, county: "Nairobi", town: "CBD", street: "Moi Ave" } });
    const from = await accountForVerifiedEmail(`joiner-${stamp}-${n}@example.com`, { googleSub: `g-${stamp}-${n}` });
    made.push(from.id);
    return { p, to, from };
  }

  it("still joins an ordinary phone account, as an SMS sign-in would open it", async () => {
    const { p, to, from } = await pair();
    expect(await joinPhoneAccount(from.id, p)).toEqual({ ok: true, customerId: to.id });
  });

  it("never opens an account its owner locked", async () => {
    const { p, to, from } = await pair({ lockedAt: new Date() });
    expect((await joinPhoneAccount(from.id, p)).ok).toBe(false);
    const after = await db.customer.findUniqueOrThrow({ where: { id: to.id } });
    expect([after.email, after.googleSub, after.lockedAt]).toEqual([null, null, to.lockedAt]);
  });

  it("never opens an account whose number may have been recycled", async () => {
    const { p, to, from } = await pair({ lastActiveAt: new Date(Date.now() - RECYCLED_AFTER_MS - 86_400_000) });
    expect((await joinPhoneAccount(from.id, p)).ok).toBe(false);
    expect((await db.customer.findUniqueOrThrow({ where: { id: to.id } })).emailVerifiedAt).toBeNull();
  });

  it("never opens an account protected by a confirmed email or a passkey", async () => {
    const a = await pair({ email: `owner-${stamp}@example.com`, emailVerifiedAt: new Date() });
    expect((await joinPhoneAccount(a.from.id, a.p)).ok).toBe(false);
    expect((await db.customer.findUniqueOrThrow({ where: { id: a.to.id } })).email).toBe(`owner-${stamp}@example.com`);

    const b = await pair();
    await db.passkey.create({ data: { customerId: b.to.id, credentialId: `cred-${stamp}`, publicKey: Buffer.from("k"), label: "iPhone" } });
    expect((await joinPhoneAccount(b.from.id, b.p)).ok).toBe(false);
    expect((await db.customer.findUniqueOrThrow({ where: { id: b.to.id } })).googleSub).toBeNull();
  });
});

describe("a session that hasn't passed the recycled-number check", () => {
  it("sees only what it made itself", () => {
    const createdAt = new Date("2026-12-01T10:00:00Z");
    expect(sinceSignIn({ fullAccess: true, createdAt })).toEqual({});
    expect(sinceSignIn({ fullAccess: false, createdAt })).toEqual({ createdAt: { gte: createdAt } });
  });
});

describe("where sign-in sends the customer next", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/checkout?step=2")).toBe("/checkout?step=2");
    expect(safeNext("/sw/account/orders")).toBe("/sw/account/orders");
  });

  it("refuses anything a browser would read as another site", () => {
    for (const bad of ["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/\t\\evil.example", "/x\\..\\\\evil.example", "https://evil.example", "evil.example"]) {
      expect(safeNext(bad), JSON.stringify(bad)).toBe("/account");
    }
  });
});

describe("the visitor's address behind nginx", () => {
  const h = (xff?: string, real?: string) => new Headers({ ...(xff !== undefined ? { "x-forwarded-for": xff } : {}), ...(real ? { "x-real-ip": real } : {}) });

  it("is the one nginx added, not one the visitor typed", () => {
    expect(clientIp(h("1.1.1.1, 203.0.113.9"))).toBe("203.0.113.9");
    expect(clientIp(h("203.0.113.9"))).toBe("203.0.113.9");
    expect(clientIp(h("1.1.1.1, 198.51.100.4, 10.0.0.2"), 2)).toBe("198.51.100.4");
    expect(clientIp(h(undefined, "203.0.113.7"))).toBe("203.0.113.7");
    expect(clientIp(h())).toBeNull();
  });
});

describe("the shopping assistant's limit", () => {
  it("isn't wiped by flooding it with made-up visitors", () => {
    const now = Date.now();
    for (let i = 0; i < 20; i++) expect(allowMessage("busy-visitor", now).ok).toBe(true);
    expect(allowMessage("busy-visitor", now).ok).toBe(false);
    for (let i = 0; i < 50_010; i++) allowMessage(`flood-${i}`, now);
    expect(allowMessage("busy-visitor", now).ok).toBe(false);
  });
});
