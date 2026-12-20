import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

import { db } from "@/lib/db";
import { syncErpContact, syncMissingErpContacts } from "@/lib/erp-contact";

const made: string[] = [];
const stamp = Date.now();
const sent: Array<Record<string, unknown>> = [];
let erpUp = true;

beforeEach(() => {
  process.env.ERP_BASE_URL = "https://erp.example";
  process.env.ERP_API_KEY = "k";
  sent.length = 0;
  erpUp = true;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (!String(url).endsWith("/api/public/v1/commerce/customers")) throw new Error(`unexpected ${url}`);
    if (!erpUp) return new Response("down", { status: 502 });
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    sent.push(body);
    return Response.json({ clientId: (body.clientId as string) ?? `client-${body.email ?? body.phone}`, matched: false }, { status: 201 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ERP_BASE_URL;
  delete process.env.ERP_API_KEY;
});
afterAll(async () => {
  await db.customer.deleteMany({ where: { id: { in: made } } });
});

async function account(data: Record<string, unknown>) {
  const c = await db.customer.create({ data });
  made.push(c.id);
  return c;
}

describe("store accounts reach the ERP's Contacts at sign-up", () => {
  it("sends an email account once it has a name, with only a confirmed email", async () => {
    const email = `c-${stamp}@example.com`;
    const c = await account({ email, emailVerifiedAt: new Date() });
    expect(await syncErpContact(c.id)).toBe(false); // no name yet (the welcome step)
    expect(sent).toHaveLength(0);
    await db.customer.update({ where: { id: c.id }, data: { firstName: "Wanjiku", lastName: "Kamau" } });
    expect(await syncErpContact(c.id)).toBe(true);
    expect(sent[0]).toEqual({ name: "Wanjiku Kamau", email });
    expect((await db.customer.findUniqueOrThrow({ where: { id: c.id } })).erpContactId).toBe(`client-${email}`);

    // A phone account with an email it only typed: the email isn't sent.
    const phone = `+2547${String(stamp).slice(-8)}`;
    const p = await account({ phone, firstName: "Otieno", email: "typed@example.com" });
    await syncErpContact(p.id);
    expect(sent[1]).toEqual({ name: "Otieno", phone });
  });

  it("adding a phone later goes to the same contact", async () => {
    const email = `d-${stamp}@example.com`;
    const c = await account({ email, emailVerifiedAt: new Date(), firstName: "Achieng", erpContactId: "client-held" });
    const phone = `+2541${String(stamp).slice(-8)}`;
    await db.customer.update({ where: { id: c.id }, data: { phone } });
    expect(await syncErpContact(c.id)).toBe(true);
    expect(sent[0]).toEqual({ name: "Achieng", phone, email, clientId: "client-held" });
  });

  it("an unreachable ERP doesn't break anything, and the daily job sends it later", async () => {
    const email = `e-${stamp}@example.com`;
    const c = await account({ email, emailVerifiedAt: new Date(), firstName: "Njeri" });
    erpUp = false;
    expect(await syncErpContact(c.id)).toBe(false);
    expect((await db.customer.findUniqueOrThrow({ where: { id: c.id } })).erpContactId).toBeNull();
    erpUp = true;
    expect(await syncMissingErpContacts(500)).toBeGreaterThanOrEqual(1);
    expect((await db.customer.findUniqueOrThrow({ where: { id: c.id } })).erpContactId).toBe(`client-${email}`);
  });

  it("does nothing on the sample catalogue", async () => {
    delete process.env.ERP_BASE_URL;
    const c = await account({ email: `f-${stamp}@example.com`, emailVerifiedAt: new Date(), firstName: "Sample" });
    expect(await syncErpContact(c.id)).toBe(false);
    expect(await syncMissingErpContacts()).toBe(0);
  });
});

it("queues profile edits durably and retries failed updates with the same ERP ID", async () => {
  const c = await account({ firstName: "QA", email: `edit-${stamp}@example.com`, emailVerifiedAt: new Date(), erpContactId: "existing", erpSyncState: "synced" });
  const edited = await db.customer.update({ where: { id: c.id }, data: { lastName: "Edited" } });
  expect(edited.erpSyncState).toBe("pending");
  erpUp = false;
  expect(await syncErpContact(c.id)).toBe(false);
  erpUp = true;
  await syncMissingErpContacts(500);
  const updated = await db.customer.findUniqueOrThrow({ where: { id: c.id }, include: { erpEvents: true } });
  expect(updated.erpContactId).toBe("existing");
  expect(updated.erpSyncState).toBe("synced");
  expect(updated.erpEvents).toHaveLength(2);
});

it("does not replace a linked contact with a different ERP identity", async () => {
  const c = await account({ firstName: "QA", email: `conflict-${stamp}@example.com`, emailVerifiedAt: new Date(), erpContactId: "original" });
  vi.stubGlobal("fetch", async () => Response.json({ clientId: "different" }));
  expect(await syncErpContact(c.id)).toBe(false);
  expect(await db.customer.findUnique({ where: { id: c.id } })).toMatchObject({ erpSyncState: "review", erpContactId: "original" });
});
