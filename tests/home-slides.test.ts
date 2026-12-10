import { describe, expect, it } from "vitest";

import { parseHomeSlides, storeLink } from "@/lib/erp/client";

const NOW = Date.parse("2026-12-09T10:00:00Z");
const slide = (over: Record<string, unknown> = {}) => ({ id: "s1", title: "Black November", link: "/deals", ...over });

describe("home slides from the ERP (A1.2)", () => {
  it("keeps links inside the store", () => {
    expect(storeLink("/deals")).toBe("/deals");
    expect(storeLink("/lipa-pole-pole?product=x")).toBe("/lipa-pole-pole?product=x");
    expect(storeLink("//evil.example/deals")).toBeUndefined();
    expect(storeLink("https://evil.example/deals")).toBeUndefined();
    expect(storeLink("javascript:alert(1)")).toBeUndefined();
    expect(storeLink("http://localhost:3000/trade-in")).toBe("/trade-in");
  });

  it("drops slides without a title or a store link", () => {
    const out = parseHomeSlides([slide(), slide({ id: "s2", title: "" }), slide({ id: "s3", link: "https://evil.example" })], NOW);
    expect(out.map((s) => s.id)).toEqual(["s1"]);
  });

  it("shows only slides live now, in order, at most six", () => {
    const body = {
      items: [
        slide({ id: "late", order: 9 }),
        slide({ id: "first", order: 1 }),
        slide({ id: "future", startsAt: "2026-12-20T00:00:00Z" }),
        slide({ id: "over", endsAt: "2026-12-01T00:00:00Z" }),
        slide({ id: "off", active: false }),
        ...Array.from({ length: 6 }, (_, i) => slide({ id: `n${i}`, order: 2 + i })),
      ],
    };
    const out = parseHomeSlides(body, NOW);
    expect(out).toHaveLength(6);
    expect(out[0]!.id).toBe("first");
    expect(out.map((s) => s.id)).not.toContain("future");
    expect(out.map((s) => s.id)).not.toContain("over");
    expect(out.map((s) => s.id)).not.toContain("off");
  });

  it("fills sensible defaults", () => {
    const [s] = parseHomeSlides([slide({ tone: "campaign" })], NOW);
    expect(s).toMatchObject({ label: "Black November", button: "Shop now", tone: "campaign" });
    expect(parseHomeSlides([slide({ tone: "neon" })], NOW)[0]!.tone).toBe("light");
  });
});
