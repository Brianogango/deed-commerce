import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { checkAddress, defaultAddress, deleteCustomer, exportCustomerData } from "@/lib/account-data";
import { db } from "@/lib/db";
import { fullName } from "@/lib/format";
import { nationalPhone } from "@/lib/phone";

describe("shared helpers", () => {
  it("names a customer and writes a number the local way", () => {
    expect(fullName({ firstName: "Jane", lastName: "Wanjiku" })).toBe("Jane Wanjiku");
    expect(fullName({ firstName: "Jane", lastName: null })).toBe("Jane");
    expect(nationalPhone("+254712345678")).toBe("0712345678");
  });
});

describe("a delivery address (A3.11)", () => {
  const raw = { label: " Home ", recipient: "Jane  W.", phone: "0712 345 678", town: "Westlands", street: "Ring Rd", landmark: "" };

  it("is cleaned up, with the phone in international form", () => {
    const r = checkAddress(raw);
    expect(r).toEqual({ ok: true, address: { label: "Home", recipient: "Jane W.", phone: "+254712345678", town: "Westlands", street: "Ring Rd", landmark: undefined } });
  });

  it("says what to fix, in plain words", () => {
    const r = checkAddress({ ...raw, recipient: "", phone: "12345", street: " " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["phone", "recipient", "street"]);
  });
});

describe("with the database", () => {
  const stamp = String(Date.now());
  let customerId = "";
  beforeAll(async () => {
    const c = await db.customer.create({ data: { phone: `+2547${stamp.slice(-8)}`, firstName: "Jane", lastName: "Wanjiku", email: "jane@example.com", kraPin: "P051234567X" } });
    customerId = c.id;
    await db.address.createMany({
      data: [
        { customerId, recipient: "Jane", phone: "+254712345678", county: "Nairobi", town: "Westlands", street: "Ring Rd", isDefault: false },
        { customerId, recipient: "Jane", phone: "+254712345678", county: "Nairobi", town: "Kilimani", street: "Argwings Kodhek", isDefault: true },
      ],
    });
    await db.session.create({ data: { customerId, tokenHash: `t-${stamp}`, expiresAt: new Date(Date.now() + 86_400_000) } });
  });
  afterAll(async () => {
    await db.session.deleteMany({ where: { customerId } });
    await db.address.deleteMany({ where: { customerId } });
    await db.customer.delete({ where: { id: customerId } });
  });

  it("checkout starts with the default address", async () => {
    expect((await defaultAddress(customerId))?.town).toBe("Kilimani");
  });

  it("the export holds the customer's own records, never a sign-in secret", async () => {
    const data = await exportCustomerData(customerId);
    expect(data.customer?.email).toBe("jane@example.com");
    expect(data.addresses).toHaveLength(2);
    expect(data.signIns).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain(`t-${stamp}`);
  });

  it("deleting removes personal details and every sign-in, and frees the number", async () => {
    await deleteCustomer(customerId);
    const c = await db.customer.findUnique({ where: { id: customerId } });
    expect(c).toMatchObject({ firstName: null, lastName: null, email: null, kraPin: null, phone: `deleted:${customerId}` });
    expect(await db.address.count({ where: { customerId } })).toBe(0);
    expect(await db.session.count({ where: { customerId, revokedAt: null } })).toBe(0);
  });
});
