import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));

import { missKey } from "@/lib/search-misses";

describe("searches that found nothing", () => {
  it("counts the same wording once, however it was typed", () => {
    expect(missKey("  HP   EliteBook 840 G10 ")).toBe("hp elitebook 840 g10");
  });
  it("masks phone and ID numbers and drops email addresses", () => {
    expect(missKey("call me 0712345678")).toBe("call me #");
    expect(missKey("{search_term_string}")).toBeNull();
    expect(missKey("jane@example.com laptop")).toBeNull();
  });
  it("ignores one-letter searches and caps the length", () => {
    expect(missKey("a")).toBeNull();
    expect(missKey("x".repeat(200))).toHaveLength(80);
  });
});
