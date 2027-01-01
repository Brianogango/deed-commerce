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
