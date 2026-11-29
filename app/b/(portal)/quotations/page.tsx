import { requireBiz } from "@/lib/business/session";
import { getQuotations } from "@/lib/erp/business";
import { KES_NUMBER } from "@/lib/format";
import { portalLink } from "@/lib/site";

const TONE = { ready: "tone-info", revised: "tone-warning", accepted: "tone-success", expired: "tone-muted", rfq: "tone-muted" } as const;
const LABEL = { ready: "Ready", revised: "Revised", accepted: "Accepted", expired: "Expired", rfq: "Awaiting quote" } as const;

/** Quotations and RFQs (A4.4). The quotation itself opens in the ERP. */
export default async function QuotationsPage() {
  const s = await requireBiz("/b/quotations");
  const id = s.user.organisation.erpCompanyId;
  const quotes = id ? await getQuotations(id) : [];
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Quotations
      </h1>
      <div className="biz-two">
        <div className="table-wrap">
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
                    <td>{new Date(q.validTo).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</td>
                    <td>{q.total ? KES_NUMBER.format(q.total) : "—"}</td>
                    <td>
                      <span className={`status-chip ${TONE[q.status]}`}>{LABEL[q.status]}</span>
                    </td>
                    <td>{link && q.status !== "rfq" ? <a href={link}>Open ↗</a> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <aside className="card" style={{ padding: 18 }}>
          <h2 className="t-h3">Accepting a quotation</h2>
          <p className="t-small t-body2" style={{ marginTop: 6 }}>
            Quotations open in Deed&apos;s portal, signed in. Acceptance creates the order here, and you can attach an LPO under Orders.
          </p>
          {!portalLink("/") ? <p className="t-small t-muted" style={{ marginTop: 8 }}>The ERP portal link isn&apos;t configured on this site yet.</p> : null}
        </aside>
      </div>
    </>
  );
}
