import Link from "next/link";

import { businessCatalogue } from "@/lib/business/catalogue";
import { requireBiz } from "@/lib/business/session";
import { KES_NUMBER } from "@/lib/format";

/**
 * Price list (A4.9): everything on Deed's store that can be bought now, at store
 * prices. A discount, when Deed gives one, comes on a quotation for that purchase.
 */
export default async function CataloguesPage() {
  await requireBiz("/b/catalogues");
  const items = await businessCatalogue();
  return (
    <div>
      <section className="card" style={{ padding: 18 }}>
        <h1 className="t-h3">Price list · {items.length} items</h1>
        <p className="t-small t-muted" style={{ marginTop: 4 }}>
          The same prices as on the store: order at them under <Link href="/b/requests/new">New request</Link>, no quotation needed. There you can also get a quotation for your LPO, ask for a better price on a quantity, or ask for something not listed.
        </p>
        <table className="table" style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Category</th>
              <th scope="col">KES</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.productId}>
                <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                  {c.name}
                </th>
                <td className="t-muted">{c.category}</td>
                <td>
                  <strong>{KES_NUMBER.format(c.price)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
