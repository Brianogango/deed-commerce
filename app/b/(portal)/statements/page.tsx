import { can } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import Link from "next/link";

import { getCompany, getInvoices, paysUpfront } from "@/lib/erp/business";
import { formatKes, KES_NUMBER } from "@/lib/format";

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}m` : `${Math.round(n / 1000)}k`);
const d = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });

/**
 * Statements and credit (A4.6). Pay by bank transfer to the account on the
 * invoice or by M-Pesa paybill with the invoice number; payments are matched in the ERP.
 */
export default async function StatementsPage() {
  const s = await requireBiz("/b/statements");
  const id = s.user.organisation.erpCompanyId;
  const [company, invoices] = await Promise.all([id ? getCompany(id) : null, id ? getInvoices(id) : []]);
  const open = invoices.filter((i) => i.status !== "paid");
  const payer = can(s.user.roles, "pay");
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Statements and credit
      </h1>
      {company && paysUpfront(company) ? (
        <p className="notice notice-info" style={{ marginBottom: 16 }}>
          <span>
            Your orders are paid upfront for now, so there&apos;s no statement yet. <Link href="/b/credit">Company credit ›</Link>
          </span>
        </p>
      ) : null}
      {company ? (
        <div className="biz-stats">
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Credit limit</p>
            <p className="account-big">{k(company.creditLimit)}</p>
            <p className="t-small t-muted">{company.creditTermsDays}-day terms</p>
          </div>
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Used</p>
            <p className="account-big">{k(company.creditUsed)}</p>
            <div className="meter-track">
              <span style={{ width: `${Math.round((company.creditUsed / company.creditLimit) * 100)}%` }} />
            </div>
          </div>
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Overdue</p>
            <p className="account-big">{company.overdue ? k(company.overdue) : "0"}</p>
            <p className="t-small t-muted">{company.overdue ? "Please settle to keep ordering on credit" : "All within terms"}</p>
          </div>
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Open invoices</p>
            <p className="account-big">{open.length}</p>
            <p className="t-small t-muted">{formatKes(open.reduce((n, i) => n + i.total, 0))}</p>
          </div>
        </div>
      ) : null}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Invoice</th>
              <th scope="col">Date</th>
              <th scope="col">Due</th>
              <th scope="col">KES</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="visually-hidden">Pay</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.number}>
                <td>
                  <strong>{i.number}</strong>
                </td>
                <td>{d(i.date)}</td>
                <td>{d(i.due)}</td>
                <td>
                  <strong>{KES_NUMBER.format(i.total)}</strong>
                </td>
                <td>
                  <span className={`status-chip ${i.status === "paid" ? "tone-success" : i.status === "overdue" ? "tone-error" : "tone-info"}`}>{i.status === "paid" ? "Paid" : i.status === "overdue" ? "Overdue" : "Open"}</span>
                </td>
                <td>
                  {i.status !== "paid" && payer ? (
                    <details className="pay-details">
                      <summary className="btn btn-primary btn-sm">Pay</summary>
                      <div className="card">
                        <p className="t-small">
                          <strong>M-Pesa paybill:</strong> business number shown on the invoice, account <strong>{i.number}</strong>
                        </p>
                        <p className="t-small">
                          <strong>Bank transfer:</strong> to the account on the invoice, reference <strong>{i.number}</strong>
                        </p>
                        <p className="t-small t-muted">Payments are matched in the ERP; this page updates when they are.</p>
                      </div>
                    </details>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
