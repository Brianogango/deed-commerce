import type { Metadata } from "next";

import { AccountHeader } from "@/components/AccountTabs";
import { WarrantyChip } from "@/components/WarrantyChip";
import { accountScope, ownedItems } from "@/lib/account";
import { formatLongDate } from "@/lib/format";
import { portalLink, whatsappLink } from "@/lib/site";

export const metadata: Metadata = { title: "Warranty", robots: { index: false } };

/**
 * Warranty centre (A3.5). Cover and dates come from the ERP e-warranty; the
 * certificate and live check open the ERP warranty page already identified.
 */
export default async function WarrantyPage() {
  const { session, orderWhere } = await accountScope("/account/warranty");
  const owned = (await ownedItems(orderWhere)).filter((o) => o.item.warrantyMonths > 0);
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/warranty" />
      <h2 className="t-h2" style={{ marginBottom: 16 }}>
        Warranty
      </h2>
      {owned.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Device</th>
                <th scope="col">Cover</th>
                <th scope="col">Ends</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {owned.map((o) => {
                const cert = portalLink(`/warranty/${encodeURIComponent(o.item.erpUnitId ?? o.item.erpProductId)}`);
                return (
                  <tr key={o.item.id}>
                    <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                      {o.item.name.split(" · ")[0]}
                      {o.item.serialMasked ? <span className="t-small t-muted" style={{ display: "block", fontWeight: 400 }}>S/N {o.item.serialMasked}</span> : null}
                    </th>
                    <td>{o.warranty.cover}</td>
                    <td>{o.warranty.endsAt ? formatLongDate(o.warranty.endsAt) : "starts on collection"}</td>
                    <td>
                      <WarrantyChip w={o.warranty} />
                    </td>
                    <td>{cert && o.warranty.status !== "pending" ? <a href={cert}>Certificate ↗</a> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="t-body2">Devices you buy from Deed show their warranty here, from the day you collect them.</p>
      )}
      <div className="account-lists" style={{ marginTop: 16 }}>
        <div className="card account-list">
          <h3 className="t-h3">Something wrong?</h3>
          <p className="t-small t-body2" style={{ margin: "6px 0 14px" }}>
            Warranty claims are booked as a repair; we check cover when the device arrives. Deed handles claims with every manufacturer for you.
          </p>
          <a className="btn btn-outline" href={portalLink("/repair/new") ?? whatsappLink("Hello Deed, I'd like to make a warranty claim.")} rel="noopener">
            Make a claim ↗
          </a>
        </div>
        <div className="card account-list">
          <h3 className="t-h3">Dead on arrival?</h3>
          <p className="t-small t-body2" style={{ margin: "6px 0 0" }}>
            If a new item doesn&apos;t work within 7 days, bring it back and we swap it from stock at once, no repair wait.
          </p>
        </div>
      </div>
    </div>
  );
}
