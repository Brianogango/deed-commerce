import { describe, expect, it } from "vitest";

import { serviceTypes } from "@/lib/leads/validate";
import { SERVICE_PAGES } from "@/lib/services";

describe("IT service pages", () => {
  it("has one page for each of the six services", () => {
    expect(SERVICE_PAGES.map((s) => s.id).sort()).toEqual(["cctv", "devices", "network", "repairs", "software", "support"]);
    expect(new Set(SERVICE_PAGES.map((s) => s.slug)).size).toBe(6);
  });
  it("opens the form with a choice the form accepts", () => {
    for (const s of SERVICE_PAGES) expect(serviceTypes(s.form.kind)).toContain(s.form.choice);
  });
  it("promises no price: those belong on the quotation", () => {
    for (const s of SERVICE_PAGES) expect(JSON.stringify(s)).not.toMatch(/KES|KSh|24\/7/);
  });
});
