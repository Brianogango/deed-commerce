import { describe, expect, it } from "vitest";

import { normaliseKenyanPhone } from "@/lib/phone";

describe("Kenyan phone numbers (§14.4: 07… and +254…)", () => {
  it.each([
    ["0712345678", "+254712345678"],
    ["0712 345 678", "+254712345678"],
    ["+254712345678", "+254712345678"],
    ["254712345678", "+254712345678"],
    ["712345678", "+254712345678"],
    ["0110 123 456", "+254110123456"],
  ])("%s → %s", (input, out) => {
    expect(normaliseKenyanPhone(input)).toBe(out);
  });

  it.each(["", "12345", "0212345678", "+255712345678", "07123456789"])("rejects %s", (input) => {
    expect(normaliseKenyanPhone(input)).toBeNull();
  });
});
