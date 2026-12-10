import { describe, expect, it } from "vitest";

import { isCheckout } from "@/lib/auth/request";

describe("sign-in on the way to checkout", () => {
  it("knows the checkout paths", () => {
    expect(isCheckout("/checkout")).toBe(true);
    expect(isCheckout("/sw/checkout")).toBe(true);
    expect(isCheckout("/checkout?point=x")).toBe(true);
    expect(isCheckout("/checkout/status/DC-1")).toBe(true);
  });
  it("leaves other places alone", () => {
    expect(isCheckout("/account")).toBe(false);
    expect(isCheckout("/checkouts")).toBe(false);
    expect(isCheckout("/account/saved?next=/checkout")).toBe(false);
  });
});
