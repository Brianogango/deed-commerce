import { describe, expect, it } from "vitest";

import { filteredDepartment } from "@/proxy";

// A plain department address is cached for everyone; one with filters is made per visit.
// proxy.ts decides which page serves a request.

describe("filteredDepartment", () => {
  it("a plain department address is left to the cached page", () => {
    expect(filteredDepartment("/c/laptops", "")).toBeNull();
    expect(filteredDepartment("/c/laptops", "?")).toBeNull();
    expect(filteredDepartment("/c/laptops/", "")).toBeNull();
  });

  it("filters, sorting and paging go to the per-visit page", () => {
    expect(filteredDepartment("/c/laptops", "?brand=hp")).toBe("/cq/laptops");
    expect(filteredDepartment("/c/desktops-monitors", "?category=monitors")).toBe("/cq/desktops-monitors");
    expect(filteredDepartment("/c/laptops", "?page=2")).toBe("/cq/laptops");
    expect(filteredDepartment("/c/laptops", "?sort=price&utm_source=x")).toBe("/cq/laptops");
  });

  it("tracking tags and the router's own marker filter nothing, so those visits are cached too", () => {
    expect(filteredDepartment("/c/laptops", "?utm_source=facebook&utm_campaign=jan")).toBeNull();
    expect(filteredDepartment("/c/laptops", "?fbclid=abc")).toBeNull();
    expect(filteredDepartment("/c/laptops", "?gclid=abc")).toBeNull();
    expect(filteredDepartment("/c/laptops", "?_rsc=1a2b3")).toBeNull();
    // the marker plus a real filter is still a filtered page
    expect(filteredDepartment("/c/laptops", "?brand=hp&_rsc=1a2b3")).toBe("/cq/laptops");
  });

  it("only department addresses: products, search and deeper paths are not touched", () => {
    expect(filteredDepartment("/p/hp-250-g8", "?item=3")).toBeNull();
    expect(filteredDepartment("/search", "?q=laptop")).toBeNull();
    expect(filteredDepartment("/c", "?brand=hp")).toBeNull();
    expect(filteredDepartment("/c/laptops/extra", "?brand=hp")).toBeNull();
    expect(filteredDepartment("/cart", "?brand=hp")).toBeNull();
  });
});
