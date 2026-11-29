import { requireBiz } from "@/lib/business/session";
import { getBudgets, getCatalogue } from "@/lib/erp/business";
import { KES_NUMBER } from "@/lib/format";

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}m` : `${Math.round(n / 1000)}k`);

/** Catalogues and budgets (A4.9). Prices are agreed with Deed sales and maintained in the ERP; read-only here. */
export default async function CataloguesPage() {
  const s = await requireBiz("/b/catalogues");
  const id = s.user.organisation.erpCompanyId;
  const [catalogue, budgets] = await Promise.all([id ? getCatalogue(id) : [], id ? getBudgets(id) : []]);
  return (
    <div className="biz-two">
      <section className="card" style={{ padding: 18 }}>
        <h1 className="t-h3">
          {s.user.organisation.name} catalogue · {catalogue.length} items
        </h1>
        <table className="table" style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">List</th>
              <th scope="col">Contract</th>
              <th scope="col">Valid to</th>
            </tr>
          </thead>
          <tbody>
            {catalogue.map((c) => (
              <tr key={c.productId}>
                <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                  {c.name}
                </th>
                <td className="t-muted">{KES_NUMBER.format(c.listPrice)}</td>
                <td>
                  <strong>{KES_NUMBER.format(c.contractPrice)}</strong>
                </td>
                <td>{new Date(c.validTo).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card" style={{ padding: 18 }}>
        <h2 className="t-h3">Budgets</h2>
        <ul className="budget-list">
          {budgets.map((b) => {
            const pct = Math.round((b.spent / b.budget) * 100);
            return (
              <li key={b.costCentre}>
                <span className="meter-row">
                  <strong>{b.department}</strong>
                  <span className="t-small t-muted">
                    {k(b.budget)} · {pct}%
                  </span>
                </span>
                <span className={`meter-track${pct >= 90 ? " is-warn" : ""}`}>
                  <span style={{ width: `${Math.min(100, pct)}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
        <p className="t-small t-muted">Requests over the remaining budget need Finance approval.</p>
      </section>
    </div>
  );
}
