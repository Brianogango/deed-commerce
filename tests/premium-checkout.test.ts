import { describe, expect, it } from "vitest";

import { receiptPdf } from "@/lib/receipt-pdf";

describe("payment receipt PDF", () => {
  const pdf = receiptPdf({
    number: "DC-10482",
    paidAt: new Date("2026-12-12T10:00:00Z"),
    customer: "Wanjiku (Test)",
    phoneMasked: "07•• ••• 678",
    payment: "M-Pesa SKL4B5585F",
    fulfilment: "Sample shop, Nairobi CBD",
    items: [
      { name: "Lenovo ThinkPad T480 — Core i5, 16 GB × 512 GB", quantity: 1, lineTotal: 33750 },
      { name: "Logitech M185 wireless mouse", quantity: 2, lineTotal: 1800 },
    ],
    subtotal: 35550,
    deliveryFee: 0,
    discount: 3750,
    total: 35550,
  });
  const text = Buffer.from(pdf).toString("latin1");

  it("is a well-formed one-page PDF", () => {
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Count 1");
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
  });

  it("carries the order, the payment and the total, and says it is not the tax invoice", () => {
    expect(text).toContain("(DC-10482)");
    expect(text).toContain("(M-Pesa SKL4B5585F)");
    expect(text).toContain("(KES 35,550)");
    expect(text).toContain("not a tax invoice");
  });

  it("escapes brackets and encodes dashes and multiplication signs", () => {
    expect(text).toContain("Wanjiku \\(Test\\)");
    expect(text).toContain("\\227");
    expect(text).toContain("\\327");
  });
});
