import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidatePath: () => {}, revalidateTag: () => {} }));
const sent: { to: string; text: string }[] = [];
vi.mock("@/lib/sms", () => ({ sendSms: async (to: string, text: string) => void sent.push({ to, text }), smsConfigured: () => false, devLastCode: () => undefined }));

import { applyInvoiceIssued, applyInvoicePaid } from "@/lib/business/erp-updates";
import { db } from "@/lib/db";
import { ErpRefusal, getInvoices, invoiceBalance, invoicePaymentStatus, payInvoiceByMpesa } from "@/lib/erp/business";

/** Paying invoices from Statements, and what finance hears (A4.6). */
const stamp = Date.now().toString();
const companyId = `co_pay_${stamp}`;
let orgId = "";
const phones = { admin: `+2547${stamp.slice(-8)}`, fin: `+2541${stamp.slice(-8)}` };
let finId = "";

beforeAll(async () => {
  delete process.env.ERP_BASE_URL;
  const org = await db.organisation.create({ data: { name: "Pay Ltd", kraPin: `P${stamp.slice(-9)}Y`, status: "active", erpCompanyId: companyId } });
  orgId = org.id;
  await db.businessUser.create({ data: { organisationId: org.id, email: `admin.${stamp}@pay.example`, name: "Admin", phone: phones.admin, roles: ["admin"], passwordHash: "x" } });
  finId = (await db.businessUser.create({ data: { organisationId: org.id, email: `fin.${stamp}@pay.example`, name: "Faith", phone: phones.fin, roles: ["finance"], passwordHash: "x" } })).id;
});

afterAll(async () => {
  await db.businessInvoicePayment.deleteMany({ where: { organisationId: orgId } });
  await db.businessUser.deleteMany({ where: { organisationId: orgId } });
  await db.organisation.delete({ where: { id: orgId } });
  await db.$disconnect();
});

describe("paying an invoice by M-Pesa", () => {
  it("sends a prompt for part of the balance, and the balance drops once it is booked", async () => {
    const before = (await getInvoices(companyId)).find((i) => i.number === "INV-2026-0901")!;
    expect(invoiceBalance(before)).toBe(284000);
    const r = await payInvoiceByMpesa(companyId, "INV-2026-0901", "+254712345678", 100000);
    expect(r.amount).toBe(100000);
    expect((await invoicePaymentStatus(companyId, r.paymentRef))?.status).toBe("pending");
    await invoicePaymentStatus(companyId, r.paymentRef);
    const done = await invoicePaymentStatus(companyId, r.paymentRef);
    expect(done).toMatchObject({ status: "booked", amount: 100000 });
    expect(done?.mpesaReceipt).toBeTruthy();
    const after = (await getInvoices(companyId)).find((i) => i.number === "INV-2026-0901")!;
    expect(invoiceBalance(after)).toBe(184000);
    expect(after.status).toBe("open");
  });

  it("refuses more than the balance, and paid invoices, with the reason", async () => {
    await expect(payInvoiceByMpesa(companyId, "INV-2026-0874", "+254712345678", 400000)).rejects.toBeInstanceOf(ErpRefusal);
    await expect(payInvoiceByMpesa(companyId, "INV-2026-0811", "+254712345678")).rejects.toMatchObject({ reason: "This invoice is already paid." });
  });

  it("another company can't read the prompt", async () => {
    const r = await payInvoiceByMpesa(companyId, "INV-2026-0874", "+254712345678", 1000);
    expect(await invoicePaymentStatus("co_someone_else", r.paymentRef)).toBeNull();
  });
});

describe("what finance hears", () => {
  it("a new invoice texts finance", async () => {
    sent.length = 0;
    expect(await applyInvoiceIssued({ company_id: companyId, invoice_number: "INV-2026-0950", total: 58000, balance: 58000 })).toBe(true);
    expect(sent.map((m) => m.to)).toEqual([phones.fin]);
    expect(sent[0]!.text).toContain("INV-2026-0950");
  });

  it("a booked payment texts whoever sent the prompt, with what is left", async () => {
    await db.businessInvoicePayment.create({ data: { ref: `PAY-T${stamp}`, organisationId: orgId, invoiceNumber: "INV-2026-0901", userId: finId, amount: 100000 } });
    sent.length = 0;
    await applyInvoicePaid({ company_id: companyId, invoice_number: "INV-2026-0901", payment_ref: `PAY-T${stamp}`, amount: 100000, balance: 184000, mpesa_receipt: "QK12AB" });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: phones.fin });
    expect(sent[0]!.text).toContain("KES 184,000 is still open");
  });
});

describe("paying an upfront order by M-Pesa", () => {
  it("prompts for the whole proforma; once paid the order is being prepared, and it can't be paid twice", async () => {
    const { createBusinessOrder, getOrders, payOrderByMpesa } = await import("@/lib/erp/business");
    const id = `co_upfront_${stamp}`;
    const placed = await createBusinessOrder(id, "upfront", { requestNumber: "PR-0401", costCentre: "GENERAL", lines: [{ productId: "p-dell-p2422h", name: "Dell P2422H", quantity: 2, unitPrice: 27_500 }], total: 55_000, deliverTo: "Head office" });
    const r = await payOrderByMpesa(id, placed.orderNumber, "+254712345678");
    expect(r.amount).toBe(55_000);
    for (let i = 0; i < 3; i++) await invoicePaymentStatus(id, r.paymentRef);
    expect((await invoicePaymentStatus(id, r.paymentRef))?.status).toBe("booked");
    expect((await getOrders(id)).find((o) => o.orderNumber === placed.orderNumber)?.status).toBe("preparing");
    await expect(payOrderByMpesa(id, placed.orderNumber, "+254712345678")).rejects.toBeInstanceOf(ErpRefusal);
  });
});
