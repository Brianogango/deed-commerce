import Link from "next/link";

import { MockMarkPaid } from "@/components/business/MockApproveOrg";
import { PayInvoice } from "@/components/business/PayInvoice";
import { AttachLpo } from "@/components/business/PortalControls";
import { can } from "@/lib/business/roles";
import { nationalPhone } from "@/lib/phone";
import { showMockControls } from "@/lib/business/test-site";
import { requireBiz } from "@/lib/business/session";
import { getOrders, type OrderStatus } from "@/lib/erp/business";
import { KES_NUMBER } from "@/lib/format";

const STATUS: Record<OrderStatus, readonly [string, string]> = {
  awaiting_quote: ["Waiting for Deed to confirm", "tone-muted"],
  awaiting_payment: ["Awaiting payment", "tone-warning"],
  awaiting_credit_approval: ["Awaiting credit approval", "tone-warning"],
  preparing: ["Preparing", "tone-info"],
  delivered: ["Delivered", "tone-success"],
  partly_delivered: ["Partly delivered", "tone-warning"],
  expired: ["Proforma expired", "tone-muted"],
  cancelled: ["Cancelled by Deed", "tone-muted"],
};

/** Orders and LPOs (A4.5). Delivery evidence comes from the ERP delivery record; the organisation never edits it. */
export default async function BizOrdersPage({ searchParams }: PageProps<"/b/orders">) {
  const s = await requireBiz("/b/orders");
  const id = s.user.organisation.erpCompanyId;
  const orders = id ? await getOrders(id) : [];
  const sel = (await searchParams).order;
  // The order that was clicked; otherwise the newest delivered one, or simply the newest.
  const selected = orders.find((o) => o.orderNumber === sel) ?? orders.find((o) => o.evidence) ?? orders[0];
  // Payment only against a proforma the ERP issued; until then the order waits for Deed.
  const toPay = orders.filter((o) => o.status === "awaiting_payment" && o.payment?.proforma);
  const waiting = orders.filter((o) => o.status === "awaiting_quote");
  const payer = can(s.user.roles, "pay");
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Orders and LPOs
      </h1>
      {waiting.map((o) => (
        <section key={o.orderNumber} className="card stack-3" style={{ padding: 18, marginBottom: 16 }} aria-label={`${o.orderNumber} waiting for Deed`}>
          <h2 className="t-h3">Waiting for Deed to confirm your quote · {o.orderNumber}</h2>
          <p className="t-body2">
            Your approval reached Deed. The sales team is checking the prices for KES {KES_NUMBER.format(o.total)}, then sends the proforma. Payment details appear here once it&apos;s issued; there&apos;s nothing to pay before then.
          </p>
        </section>
      ))}
      {toPay.map((o) => {
        const p = o.payment!;
        return (
          <section key={o.orderNumber} className="card stack-3" style={{ padding: 18, marginBottom: 16 }} aria-label={`Pay ${o.orderNumber}`}>
            <h2 className="t-h3">
              Pay proforma {p.proforma} · KES {KES_NUMBER.format(p.amount)}
            </h2>
            <p className="t-body2">
              {o.orderNumber} is approved. Deed prepares it once the payment arrives{p.payBy ? `; the proforma holds these prices until ${day(p.payBy)}` : ""}.
            </p>
            <ul className="t-body2" style={{ margin: 0, paddingLeft: 18 }}>
              <li>
                M-Pesa: Paybill <strong>{p.paybill}</strong>, account <strong>{p.account}</strong>
              </li>
              {p.bankName && p.bankAccount ? (
                <li>
                  Bank transfer: {p.bankName}, account <strong>{p.bankAccount}</strong>, reference <strong>{p.account}</strong>
                </li>
              ) : null}
            </ul>
            {payer ? (
              <div className="stack-3">
                <p className="t-body2">
                  <strong>Pay now by M-Pesa</strong>
                </p>
                <PayInvoice order invoiceNumber={o.orderNumber} balance={p.amount} phone={s.user.phone ? nationalPhone(s.user.phone) : ""} />
              </div>
            ) : null}
            <p className="t-small t-muted">
              Paid by M-Pesa prompt, the order moves to Preparing here by itself and the invoice is emailed. A paybill or bank payment is matched by Deed&apos;s accounts team first, so it can take until the next working day.
            </p>
            {showMockControls() ? <MockMarkPaid orderNumber={o.orderNumber} /> : null}
          </section>
        );
      })}
      <div className="table-wrap" tabIndex={0}>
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
              const [label, tone] = STATUS[o.status] ?? [o.status, "tone-muted"];
              return (
                <tr key={o.orderNumber}>
                  <td>
                    <Link href={`/b/orders?order=${o.orderNumber}`} scroll={false}>
                      <strong>{o.orderNumber}</strong>
                    </Link>
                  </td>
                  <td>
                    {o.lpo ? <span style={{ display: "block" }}>{o.lpo}</span> : null}
                    {o.lpoFile ? (
                      <a className="t-small" href={`/b/orders/lpo?order=${encodeURIComponent(o.orderNumber)}`}>
                        Signed copy
                      </a>
                    ) : o.status === "cancelled" ? null : (
                      <Link className="t-small" href={`/b/orders?order=${encodeURIComponent(o.orderNumber)}#lpo`} scroll={false}>
                        {o.lpo ? "Add the signed copy ›" : "Attach LPO ›"}
                      </Link>
                    )}
                  </td>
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
      {!orders.length ? (
        <p className="t-body2" style={{ marginTop: 12 }}>
          No orders yet. An approved purchase request becomes an order here. <Link href="/b/requests/new">Raise a request</Link>
        </p>
      ) : null}
      {selected ? (
        <section className="card" style={{ padding: 18, marginTop: 16 }}>
          <h2 className="t-h3">{selected.orderNumber} · delivery and LPO</h2>
          {selected.evidence ? (
            <p className="t-small t-body2" style={{ marginTop: 6 }}>
              Delivery note {selected.evidence.note} · signed by {selected.evidence.signedBy} · {new Date(selected.evidence.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })}
              {selected.evidence.serials.length ? ` · serial numbers (${selected.evidence.serials.length}): ${selected.evidence.serials.join(", ")}` : ""}
            </p>
          ) : (
            <p className="t-small t-muted" style={{ marginTop: 6 }}>Not delivered yet. The signed note and serials appear here once Deed delivers.</p>
          )}
          <p className="action-row" style={{ marginTop: 10 }}>
            {selected.invoice ? <span className="text-link">Tax invoice {selected.invoice}</span> : null}
            <a className="text-link" href="mailto:business@deed.africa">
              Report a problem ›
            </a>
          </p>
          {selected.status === "cancelled" ? null : (
            <div id="lpo" style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
              <h3 className="t-h3" style={{ fontSize: 16 }}>
                LPO
              </h3>
              {selected.lpoFile ? (
                <p className="t-small t-body2" style={{ margin: "6px 0 10px" }}>
                  {selected.lpo} · signed copy uploaded by {selected.lpoFile.by} on {new Date(selected.lpoFile.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })} ·{" "}
                  <a href={`/b/orders/lpo?order=${encodeURIComponent(selected.orderNumber)}`}>Download {selected.lpoFile.name}</a>
                </p>
              ) : (
                <p className="t-small t-muted" style={{ margin: "6px 0 10px" }}>
                  {selected.lpo ? `LPO ${selected.lpo} is on this order without its signed copy. ` : ""}Upload the LPO as signed and stamped. Deed delivers credit orders against a signed LPO.
                </p>
              )}
              <AttachLpo key={`${selected.orderNumber}:${selected.lpoFile?.at ?? ""}`} orderNumber={selected.orderNumber} lpo={selected.lpo} company={s.user.organisation.name} replacing={Boolean(selected.lpoFile)} />
            </div>
          )}
        </section>
      ) : null}
    </>
  );
}
