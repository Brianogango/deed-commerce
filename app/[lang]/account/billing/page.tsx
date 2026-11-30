import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { KES_NUMBER } from "@/lib/format";
import { maskReceipt } from "@/lib/orders";

export const metadata: Metadata = { title: "Billing", robots: { index: false } };

const date = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

/**
 * Billing (A3.6): every payment, receipt, tax invoice and credit note.
 * Invoices show "Issuing…" until KRA eTIMS has accepted them.
 */
export default async function BillingPage() {
  const { session, orderWhere } = await accountScope("/account/billing");
  const [payments, refunds] = await Promise.all([
    db.payment.findMany({ where: { status: "BOOKED", order: orderWhere }, include: { order: true }, orderBy: { createdAt: "desc" } }),
    db.returnRequest.findMany({ where: { order: orderWhere, refundStatus: { in: ["SENT", "COMPLETED"] } }, include: { order: true }, orderBy: { updatedAt: "desc" } }),
  ]);
  const rows = [
    ...payments.map((p) => ({
      key: p.id,
      at: p.createdAt,
      what: `Payment · order ${p.order.number}`,
      href: `/orders/${p.order.number}`,
      method: p.method === "CARD" ? `Card${p.cardSummary ? ` · ${p.cardSummary}` : ""}` : p.mpesaReceipt ? `M-Pesa · ${maskReceipt(p.mpesaReceipt)}` : "M-Pesa",
      amount: p.amount,
      doc: p.order.invoiceNumber ? `Tax invoice ${p.order.invoiceNumber} · eTIMS ✓` : "Tax invoice · issuing…",
    })),
    ...refunds.map((r) => ({
      key: r.id,
      at: r.updatedAt,
      what: `Refund · return ${r.number ?? ""}`,
      href: `/account/returns/${r.id}`,
      method: r.refundPhone ? `To M-Pesa ${r.refundPhone.slice(0, 6)}•••` : "M-Pesa",
      amount: -(r.refundAmount ?? 0),
      doc: r.creditNote ? `Credit note ${r.creditNote}` : "Credit note · issuing…",
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/billing" />
      <h2 className="t-h2" style={{ marginBottom: 16 }}>
        Billing
      </h2>
      {rows.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">What</th>
                <th scope="col">Paid with</th>
                <th scope="col">KES</th>
                <th scope="col">Document</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{date(r.at)}</td>
                  <td>
                    <Link href={r.href}>{r.what}</Link>
                  </td>
                  <td>{r.method}</td>
                  <td>
                    <strong className={r.amount < 0 ? "t-success" : undefined}>{r.amount < 0 ? `− ${KES_NUMBER.format(-r.amount)}` : KES_NUMBER.format(r.amount)}</strong>
                  </td>
                  <td>{r.doc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="t-body2">Payments, tax invoices and refunds appear here.</p>
      )}
      <p className="t-small t-muted" style={{ marginTop: 12 }}>
        Tax invoices are issued through KRA eTIMS and sent to you by SMS when accepted. Business invoices carry your company KRA PIN.
      </p>
    </div>
  );
}
