import { describe, expect, it } from "vitest";

import { findBySlug } from "@/lib/erp/find-by-slug";
import type { Product } from "@/lib/erp/types";

const list = ["wired-usb-mouse-b87648", "lenovo-l490-a1b2c", "hp-l490-zz99x", "dell-l490-zz99x", "cctv-kit"].map((slug) => ({ slug }) as Product);

describe("a product's address after it is renamed", () => {
  it("still finds it by its id", () => {
    expect(findBySlug(list, "generic-dell-wired-usb-mouse-b87648")?.slug).toBe("wired-usb-mouse-b87648");
    expect(findBySlug(list, "wired-usb-mouse-b87648")?.slug).toBe("wired-usb-mouse-b87648");
  });
  it("never guesses", () => {
    expect(findBySlug(list, "old-name-zz99x")).toBeNull();
    expect(findBySlug(list, "some-other-kit")).toBeNull();
    expect(findBySlug(list, "nothing-abcdef")).toBeNull();
  });
});

it("keeps three-character unit links only for unambiguous renewed listings", () => {
  const renewed = (slug: string) => ({ slug, mode: "deed_renewed", unit: {} } as Product);
  const unit = renewed("lenovo-thinkpad-l490-g1e");
  const other = renewed("hp-elitebook-g1e");
  expect(findBySlug([unit], "old-name-g1e", true)).toBe(unit);
  expect(findBySlug([unit], "old-name-g1e")).toBeNull();
  expect(findBySlug([unit, other], "old-name-g1e", true)).toBeNull();
  expect(findBySlug([unit, other], unit.slug, true)).toBe(unit);
  expect(findBySlug([renewed("old-model-nqs")], "test-nqs", true)?.slug).toBe("old-model-nqs");
  expect(findBySlug(list, "printer-kit", true)).toBeNull();
});
