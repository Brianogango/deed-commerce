import { describe, expect, it } from "vitest";

import { validateLead } from "@/lib/leads/validate";

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

const good = {
  serviceType: "CCTV installation",
  contactName: "Wanjiru",
  phone: "0712 345 678",
  details: "Six cameras for a two-storey office.",
};

describe("quote request validation (§13)", () => {
  it("accepts a complete request and normalises the phone", () => {
    const { lead, errors } = validateLead(form(good), "it_service", "/services");
    expect(errors).toEqual({});
    expect(lead).toMatchObject({ phone: "+254712345678", kind: "it_service", source: "/services" });
  });

  it("explains each problem in plain words", () => {
    const { lead, errors } = validateLead(form({ ...good, phone: "12", serviceType: "Hack", details: "x" }), "it_service", "/services");
    expect(lead).toBeUndefined();
    expect(errors.phone).toMatch(/Kenyan mobile number/);
    expect(errors.serviceType).toBeDefined();
    expect(errors.details).toBeDefined();
  });

  it("asks businesses for their organisation", () => {
    const { errors } = validateLead(form({ ...good, serviceType: "Laptops for a team" }), "business", "/business");
    expect(errors.company).toBeDefined();
  });
});
