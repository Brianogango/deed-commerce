import Link from "next/link";

import { AttachLpo } from "@/components/business/PortalControls";
import { requireBiz } from "@/lib/business/session";
import { getOrders } from "@/lib/erp/business";
import { KES_NUMBER } from "@/lib/format";

const STATUS = { awaiting_credit_approval: ["Awaiting credit approval", "tone-warning"], preparing: ["Preparing", "tone-info"], delivered: ["Delivered", "tone-success"], partly_delivered: ["Partly delivered", "tone-warning"] } as const;

/** Orders and LPOs (A4.5). Delivery evidence comes from the ERP delivery record; the organisation never edits it. */
export default async function BizOrdersPage({ searchParams }: PageProps<"/b/orders">) {
  const s = await requireBiz("/b/orders");
  const id = s.user.organisation.erpCompanyId;
  const orders = id ? await getOrders(id) : [];
  const sel = (await searchParams).order;
  const selected = orders.find((o) => o.orderNumber === sel) ?? orders.find((o) => o.evidence);
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Orders and LPOs
      </h1>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">LPO</th>
              <th scope="col">Items</th>
              <th scope="col">KES</th>
              <th scope="col">Delivery</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const [label, tone] = STATUS[o.status];
              return (
                <tr key={o.orderNumber}>
                  <td>
                    <Link href={`/b/orders?order=${o.orderNumber}`} scroll={false}>
                      <strong>{o.orderNumber}</strong>
                    </Link>
                  </td>
                  <td>{o.lpo ?? <AttachLpo orderNumber={o.orderNumber} />}</td>
                  <td>{o.items.replace(/ \[[A-Z]+-\d+\]$/, "")}</td>
                  <td>
                    <strong>{KES_NUMBER.format(o.total)}</strong>
                  </td>
                  <td>{o.delivery}</td>
                  <td>
                    <span className={`status-chip ${tone}`}>{label}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {selected ? (
        <section className="card" style={{ padding: 18, marginTop: 16 }}>
          <h2 className="t-h3">{selected.orderNumber} · delivery evidence</h2>
          {selected.evidence ? (
            <p className="t-small t-body2" style={{ marginTop: 6 }}>
              Delivery note {selected.evidence.note} · signed by {selected.evidence.signedBy} · {new Date(selected.evidence.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · serial numbers ({selected.evidence.serials.length}): {selected.evidence.serials.join(", ")}
            </p>
          ) : (
            <p className="t-small t-muted" style={{ marginTop: 6 }}>Not delivered yet. The signed note and serials appear here once Deed delivers.</p>
          )}
          <p className="action-row" style={{ marginTop: 10 }}>
            {selected.invoice ? <span className="text-link">Tax invoice {selected.invoice}</span> : null}
            {!selected.lpo ? <AttachLpo orderNumber={selected.orderNumber} /> : null}
            <a className="text-link" href="mailto:business@deed.africa">
              Report a problem ›
            </a>
          </p>
        </section>
      ) : null}
    </>
  );
}
