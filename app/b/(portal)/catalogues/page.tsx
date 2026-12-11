import { requireBiz } from "@/lib/business/session";
import { getCatalogue } from "@/lib/erp/business";
import { KES_NUMBER } from "@/lib/format";

/** The company catalogue (A4.9). Deed doesn't see or show the company's own budgets. Prices are agreed with Deed sales and maintained in the ERP; read-only here. */
export default async function CataloguesPage() {
  const s = await requireBiz("/b/catalogues");
  const id = s.user.organisation.erpCompanyId;
  const catalogue = id ? await getCatalogue(id) : [];
  return (
    <div>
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
    </div>
  );
}
