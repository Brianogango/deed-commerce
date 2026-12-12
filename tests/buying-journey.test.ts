import { describe, expect, it } from "vitest";

import { editDistance, nearMatch } from "@/lib/fuzzy";
import { matchesRate, nearRate } from "@/lib/erp/delivery-rates";
import { technicianName } from "@/lib/erp/technician";

describe("typo-tolerant matching", () => {
  it("counts one slip", () => {
    expect(editDistance("kilimni", "kilimani")).toBe(1);
    expect(editDistance("nakrue", "nakuru")).toBe(2);
    expect(editDistance("abc", "xyz", 1)).toBe(2);
  });
  it("finds delivery areas a typo away, only when nothing matches exactly", () => {
    const kilimani = { place: "Kilimani", region: "Nairobi" };
    expect(matchesRate(kilimani, "kilimni")).toBe(false);
    expect(nearRate(kilimani, "kilimni")).toBe(true);
    expect(nearRate({ place: "Nakuru", region: "Rift Valley" }, "nakru")).toBe(true);
    expect(nearRate({ place: "Kisumu", region: "Nyanza" }, "kilimni")).toBe(false);
  });
  it("keeps short words exact", () => {
    expect(nearMatch("cbd", "Nairobi CBD")).toBe(true);
    expect(nearMatch("cbx", "Nairobi CBD")).toBe(false);
  });
});

describe("technician on the bench record", () => {
  it("hides placeholder accounts", () => {
    for (const n of ["Test", "test 1", "Admin", "Administrator", "", "  ", null, undefined, "N/A", "demo"]) expect(technicianName(n)).toBe("Deed workshop");
  });
  it("keeps real names", () => {
    expect(technicianName("T. Mwangi")).toBe("T. Mwangi");
    expect(technicianName("Testimony Otieno")).toBe("Testimony Otieno");
  });
});

describe("one search-engine page per renewed model and configuration", () => {
  it("points every unit at the best-value unit of its own configuration, never at another memory or storage", async () => {
    const { getProducts } = await import("@/lib/erp/client");
    const { configKey, modelPage, oneCardPerModel, availability } = await import("@/lib/catalog");
    const all = await getProducts();
    const units = all.filter((p) => p.mode === "deed_renewed" && availability(p).orderable);
    for (const u of units) {
      const page = modelPage(u, all);
      expect(configKey(page)).toBe(configKey(u));
      const card = oneCardPerModel(units.filter((x) => configKey(x) === configKey(u)))[0]!;
      expect(page.id).toBe(card.id);
    }
    const newItem = all.find((p) => p.mode === "new_stocked")!;
    expect(modelPage(newItem, all).id).toBe(newItem.id);
  });
});
