import { afterAll, describe, expect, it } from "vitest";

import { hashPassword } from "@/lib/business/crypto";
import { phoneTaken } from "@/lib/business/phone-owner";
import { db } from "@/lib/db";

/** Reset codes go to the phone, so two portal users can't share one number. */
const stamp = Date.now().toString();
const phone = `+2547${stamp.slice(-8)}`;
let orgId = "";

afterAll(async () => {
  await db.businessUser.deleteMany({ where: { organisationId: orgId } });
  if (orgId) await db.organisation.delete({ where: { id: orgId } });
  await db.$disconnect();
});

describe("one mobile number per portal user", () => {
  it("sees a number that another active user has, but not the user's own", async () => {
    const org = await db.organisation.create({ data: { name: "Phone Ltd", kraPin: `P${stamp.slice(-9)}Q`, status: "active" } });
    orgId = org.id;
    const u = await db.businessUser.create({ data: { organisationId: org.id, email: `p.${stamp}@phone.example`, name: "P", phone, roles: ["requester"], passwordHash: hashPassword("blue tractor in nyeri") } });
    expect(await phoneTaken(phone)).toBe(true);
    expect(await phoneTaken(phone, u.id)).toBe(false);
    await db.businessUser.update({ where: { id: u.id }, data: { active: false } });
    expect(await phoneTaken(phone)).toBe(false);
  });
});
