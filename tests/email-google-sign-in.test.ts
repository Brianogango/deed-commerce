import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { accountForVerifiedEmail } from "@/lib/auth/accounts";
import { googleStandIn, profileFromIdToken } from "@/lib/auth/google";
import { factorsOf, joinPhoneAccount } from "@/lib/auth/security";
import { db } from "@/lib/db";
import { validateCheckout } from "@/lib/orders";

const CLIENT = "client-123.apps.googleusercontent.com";
const token = (claims: Record<string, unknown>) => `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
const good = { iss: "https://accounts.google.com", aud: CLIENT, exp: Math.floor(Date.now() / 1000) + 600, nonce: "n-1", sub: "1099", email: "Wanjiku@Example.com", email_verified: true, given_name: "Wanjiku", family_name: "Kamau" };

describe("Continue with Google: the ID token", () => {
  it("gives the verified profile, email lower-cased", () => {
    expect(profileFromIdToken(token(good), { clientId: CLIENT, nonce: "n-1" })).toEqual({ sub: "1099", email: "wanjiku@example.com", givenName: "Wanjiku", familyName: "Kamau" });
  });

  it("refuses another app's token, an old one, a replayed one, a stranger's issuer and an unverified email", () => {
    const check = (c: Record<string, unknown>) => profileFromIdToken(token({ ...good, ...c }), { clientId: CLIENT, nonce: "n-1" });
    expect(check({ aud: "someone-else" })).toEqual({ error: "audience" });
    expect(check({ exp: Math.floor(Date.now() / 1000) - 5 })).toEqual({ error: "expired" });
    expect(check({ nonce: "n-2" })).toEqual({ error: "nonce" });
    expect(check({ iss: "https://evil.example" })).toEqual({ error: "issuer" });
    expect(check({ email_verified: false })).toEqual({ error: "unverified_email" });
    expect(profileFromIdToken("garbage", { clientId: CLIENT, nonce: "n-1" })).toEqual({ error: "bad_token" });
  });

  it("has a stand-in only on test sites without Google keys", () => {
    delete process.env.ERP_BASE_URL;
    expect(googleStandIn()).toBe(true);
    process.env.GOOGLE_CLIENT_ID = CLIENT;
    process.env.GOOGLE_CLIENT_SECRET = "s";
    expect(googleStandIn()).toBe(false);
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    process.env.SITE_ENV = "production";
    expect(googleStandIn()).toBe(false);
    delete process.env.SITE_ENV;
  });
});

describe("accounts without a phone number", () => {
  const made: string[] = [];
  const email = `t-${Date.now()}@example.com`;
  afterAll(async () => {
    await db.customer.deleteMany({ where: { id: { in: made } } });
  });

  it("a new email opens an account with no phone; the same email and Google find it again", async () => {
    const a = await accountForVerifiedEmail(email);
    made.push(a.id);
    expect(a.created).toBe(true);
    const c = await db.customer.findUniqueOrThrow({ where: { id: a.id } });
    expect(c.phone).toBeNull();
    expect(c.emailVerifiedAt).not.toBeNull();
    expect(await accountForVerifiedEmail(email)).toEqual({ id: a.id, created: false });
    // Google with the same (verified) email joins the same account, and is found by its id after.
    expect(await accountForVerifiedEmail(email, { googleSub: `g-${email}` })).toEqual({ id: a.id, created: false });
    expect(await accountForVerifiedEmail(`changed-${email}`, { googleSub: `g-${email}` })).toEqual({ id: a.id, created: false });
  });

  it("an email someone only typed (never confirmed) doesn't open that account", async () => {
    const typed = `typed-${email}`;
    const phoneAccount = await db.customer.create({ data: { phone: `+2547${String(Date.now()).slice(-8)}`, email: typed } });
    made.push(phoneAccount.id);
    const a = await accountForVerifiedEmail(typed);
    made.push(a.id);
    expect(a.id).not.toBe(phoneAccount.id);
  });

  it("no SMS code to prove it's you without a number", async () => {
    expect((await factorsOf({ id: "nobody", email: null, emailVerifiedAt: null, phone: null })).smsAllowed).toBe(false);
  });

  it("checkout asks such an account for a phone, for SMS updates", () => {
    const base = { fulfilment: "collect" as const, locationId: "loc-cbd", receipt: "personal" as const, mpesaPhone: "0712345678", expectedTotal: 1 };
    expect(validateCheckout({ ...base, contactPhone: "12" }).contactPhone).toBeTruthy();
    expect(validateCheckout({ ...base, contactPhone: "0712 345 678" }).contactPhone).toBeUndefined();
    expect(validateCheckout(base).contactPhone).toBeUndefined();
  });

  it("an email account that holds nothing joins the number's existing account; one with orders doesn't", async () => {
    const phone = `+2547${String(Date.now()).slice(-8)}`;
    const phoneAccount = await db.customer.create({ data: { phone, firstName: "Brian" } });
    made.push(phoneAccount.id);
    await db.address.create({ data: { customerId: phoneAccount.id, recipient: "B", phone, county: "Nairobi", town: "CBD", street: "Moi Ave" } });
    const fresh = await accountForVerifiedEmail(`join-${email}`, { googleSub: `g-join-${email}` });
    made.push(fresh.id);
    expect(await joinPhoneAccount(fresh.id, phone)).toEqual({ ok: true, customerId: phoneAccount.id });
    const joined = await db.customer.findUniqueOrThrow({ where: { id: phoneAccount.id } });
    expect([joined.email, joined.googleSub, Boolean(joined.emailVerifiedAt)]).toEqual([`join-${email}`, `g-join-${email}`, true]);
    // The email now signs in to the number's account.
    expect((await accountForVerifiedEmail(`join-${email}`)).id).toBe(phoneAccount.id);

    const busy = await accountForVerifiedEmail(`busy-${email}`);
    made.push(busy.id);
    await db.address.create({ data: { customerId: busy.id, recipient: "X", phone, county: "Nairobi", town: "CBD", street: "Moi Ave" } });
    expect((await joinPhoneAccount(busy.id, phone)).ok).toBe(false);
  });
});

