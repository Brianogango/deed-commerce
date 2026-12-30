import { can } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import Link from "next/link";

import { PayInvoice } from "@/components/business/PayInvoice";
import { creditHasLimit, creditHasPeriod, erpReads, getCompany, getInvoices, invoiceBalance, paysUpfront } from "@/lib/erp/business";
import { formatKes, KES_NUMBER } from "@/lib/format";
import { nationalPhone } from "@/lib/phone";

/** Short money for the tiles: 1.25m, 480k, and small amounts in full (never "0k"). */
const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}m` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));
const d = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });

/**
 * Statements and credit (A4.6). Finance and administrators pay an open invoice
 * here with an M-Pesa prompt (part payments allowed; the ERP books it against the
 * invoice), or by paybill or bank transfer with the invoice number as the reference.
 */
export default async function StatementsPage() {
  const s = await requireBiz("/b/statements");
  const id = s.user.organisation.erpCompanyId;
  const erp = erpReads();
  const [company, invoices] = await Promise.all([id ? erp.read("company", getCompany(id), null) : null, id ? erp.read("invoices", getInvoices(id), []) : []]);
  const open = invoices.filter((i) => i.status !== "paid");
  // On credit, and whether that credit has a limit (credit by period only has none).
  const onCredit = company ? !paysUpfront(company) : false;
  const limited = company ? creditHasLimit(company) : true;
  const payer = can(s.user.roles, "pay");
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Statements and credit
      </h1>
      {erp.failed.length ? (
        <p className="notice notice-warning" role="status" style={{ marginBottom: 16 }}>
          We couldn&apos;t reach Deed&apos;s system just now, so your {erp.failed.includes("invoices") ? "invoices" : "credit figures"} can&apos;t be shown. Refresh in a minute.
        </p>
      ) : null}
      {company && paysUpfront(company) ? (
        <p className="notice notice-info" style={{ marginBottom: 16 }}>
          <span>
            Your orders are paid upfront for now{invoices.length ? "" : ", so there's no statement yet"}. <Link href="/b/credit">Company credit ›</Link>
          </span>
        </p>
      ) : null}
      {company ? (
        <div className="biz-stats">
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Credit limit</p>
            <p className="account-big">{onCredit ? (limited ? k(company.creditLimit) : "No limit") : "None"}</p>
            <p className="t-small t-muted">{onCredit ? `${company.creditTermsDays}-day terms` : "Orders are paid upfront"}</p>
          </div>
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Used</p>
            <p className="account-big">{k(company.creditUsed)}</p>
            {company.creditOrdered ? <p className="t-small t-muted">{formatKes(company.creditOrdered)} ordered, not invoiced yet</p> : null}
            <div className="meter-track">
              {/* No limit, nothing used: an empty bar, not a full one (0 ÷ 0 isn't a width). */}
              <span style={{ width: `${limited && company.creditLimit > 0 ? Math.min(100, Math.round((company.creditUsed / company.creditLimit) * 100)) : 0}%` }} />
            </div>
          </div>
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Overdue</p>
            <p className="account-big">{company.overdue ? k(company.overdue) : "0"}</p>
            <p className="t-small t-muted">{company.overdue ? (onCredit && creditHasPeriod(company) ? "Please settle to keep ordering on credit" : "Past its due date: please settle it") : "All within terms"}</p>
          </div>
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Open invoices</p>
            <p className="account-big">{open.length}</p>
            <p className="t-small t-muted">{formatKes(open.reduce((n, i) => n + invoiceBalance(i), 0))}</p>
          </div>
        </div>
      ) : null}
      <div className="table-wrap" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Invoice</th>
              <th scope="col">Date</th>
              <th scope="col">Due</th>
              <th scope="col">KES</th>
              <th scope="col">Still owed</th>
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
                  {i.etims ? <span className="t-small t-muted" style={{ display: "block" }}>eTIMS {i.etims.invoiceNumber}</span> : null}
                  <a className="t-small" style={{ display: "block" }} href={`/b/statements/${encodeURIComponent(i.number)}/pdf`} download>
                    Download PDF
                  </a>
                </td>
                <td>{d(i.date)}</td>
                <td>{d(i.due)}</td>
                <td>
                  <strong>{KES_NUMBER.format(i.total)}</strong>
                </td>
                <td>{i.status === "paid" ? "—" : KES_NUMBER.format(invoiceBalance(i))}</td>
                <td>
                  <span className={`status-chip ${i.status === "paid" ? "tone-success" : i.status === "overdue" ? "tone-error" : "tone-info"}`}>{i.status === "paid" ? "Paid" : i.status === "overdue" ? "Overdue" : "Open"}</span>
                </td>
                <td>
                  {i.status !== "paid" && payer ? (
                    <details className="pay-details">
                      <summary className="btn btn-primary btn-sm">Pay</summary>
                      <div className="card pay-card stack-3">
                        <h3 className="pay-card-title">Pay {i.number} by M-Pesa</h3>
                        <PayInvoice invoiceNumber={i.number} balance={invoiceBalance(i)} phone={s.user.phone ? nationalPhone(s.user.phone) : ""} />
                        <p className="t-small t-muted">
                          Or pay by M-Pesa paybill (account <strong>{i.number}</strong>) or bank transfer to the account on the invoice, reference <strong>{i.number}</strong>. Those are matched in the ERP and show here once they are.
                        </p>
                      </div>
                    </details>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!invoices.length && !erp.failed.includes("invoices") ? <p className="t-body2" style={{ marginTop: 12 }}>No invoices yet. Each order&apos;s tax invoice appears here once Deed issues it.</p> : null}
    </>
  );
}
