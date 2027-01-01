import { describe, expect, it } from "vitest";

import { serviceTypes } from "@/lib/leads/validate";
import { SERVICE_PAGES } from "@/lib/services";

describe("IT service pages", () => {
  it("has one page for each service", () => {
    expect(SERVICE_PAGES.map((s) => s.id).sort()).toEqual(["cctv", "devices", "disposal", "network", "repairs", "software", "support"]);
    expect(new Set(SERVICE_PAGES.map((s) => s.slug)).size).toBe(7);
  });
  it("opens the form with a choice the form accepts", () => {
    for (const s of SERVICE_PAGES) expect(serviceTypes(s.form.kind)).toContain(s.form.choice);
  });
  it("says site visits are charged, and never that they are free", () => {
    for (const id of ["support", "cctv", "network"]) expect(SERVICE_PAGES.find((s) => s.id === id)!.visitNote).toMatch(/charged/);
    for (const s of SERVICE_PAGES) expect(JSON.stringify(s)).not.toMatch(/costs nothing|free survey|free site|no charge/i);
  });
  it("promises no price: those belong on the quotation", () => {
    for (const s of SERVICE_PAGES) expect(JSON.stringify(s)).not.toMatch(/KES|KSh|24\/7/);
  });
});
