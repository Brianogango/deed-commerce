import Link from "next/link";

import { can } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { erpReads, getQuotations } from "@/lib/erp/business";
import { KES_NUMBER } from "@/lib/format";
import { portalLink } from "@/lib/site";

const TONE = { ready: "tone-info", revised: "tone-warning", accepted: "tone-success", expired: "tone-muted", rfq: "tone-muted" } as const;
const LABEL = { ready: "Ready", revised: "Revised", accepted: "Accepted", expired: "Expired", rfq: "Awaiting quote" } as const;

/** Quotations and RFQs (A4.4). Accepting one goes through the approval rules; the quotation itself opens in the ERP. */
export default async function QuotationsPage() {
  const s = await requireBiz("/b/quotations");
  const id = s.user.organisation.erpCompanyId;
  const erp = erpReads();
  const [quotes, inApproval] = await Promise.all([
    id ? erp.read("quotations", getQuotations(id), []) : [],
    db.purchaseRequest.findMany({ where: { organisationId: s.user.organisationId, quotationNumber: { not: null }, state: { in: ["pending", "ordered", "delivered"] } }, select: { quotationNumber: true, number: true, state: true } }),
  ]);
  const requestFor = new Map(inApproval.map((r) => [r.quotationNumber!, r]));
  const mayRequest = can(s.user.roles, "request");
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Quotations
      </h1>
      {erp.failed.length ? (
        <p className="notice notice-warning" role="status" style={{ marginBottom: 16 }}>
          We couldn&apos;t reach Deed&apos;s system just now, so your quotations can&apos;t be shown. Refresh in a minute.
        </p>
      ) : null}
      <div className="biz-two">
        <div className="table-wrap" tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Quotation</th>
                <th scope="col">For</th>
                <th scope="col">Valid to</th>
                <th scope="col">KES</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => {
                const link = portalLink(q.portalPath);
                return (
                  <tr key={q.number}>
                    <td>
                      <strong>{q.number}</strong>
                    </td>
                    <td>{q.forText}</td>
                    <td>{new Date(q.validTo).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" })}</td>
                    <td>{q.total ? KES_NUMBER.format(q.total) : "—"}</td>
                    <td>
                      <span className={`status-chip ${TONE[q.status]}`}>{LABEL[q.status]}</span>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {(() => {
                        const pr = requestFor.get(q.number);
                        if (pr) return <Link href="/b/requests">{pr.state === "pending" ? `In approval · ${pr.number}` : pr.number}</Link>;
                        if (mayRequest && (q.status === "ready" || q.status === "revised")) return <Link className="btn btn-secondary btn-sm" href={`/b/requests/new?quotation=${encodeURIComponent(q.number)}`}>Accept</Link>;
                        return null;
                      })()}
                      {link && q.status !== "rfq" ? (
                        <a href={link} style={{ marginLeft: 10 }}>
                          Open ↗
                        </a>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {!quotes.length && !erp.failed.length ? (
                <tr>
                  <td colSpan={6} className="t-body2">
                    No quotations yet. Listed items need none: order them under <Link href="/b/requests/new">New request</Link>. There you can also get a quotation for your LPO, ask for a better price, or ask for something not listed.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <aside className="card" style={{ padding: 18 }}>
          <h2 className="t-h3">Accepting a quotation</h2>
          <p className="t-small t-body2" style={{ marginTop: 6 }}>
            Press Accept on a ready quotation. It goes through your approval rules like any purchase request; when the last approver agrees, Deed turns it into your order at the quoted prices. Attach an LPO under Orders.
          </p>
        </aside>
      </div>
    </>
  );
}
