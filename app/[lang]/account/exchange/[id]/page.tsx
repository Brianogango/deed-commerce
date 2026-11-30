import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { MockExchange } from "@/components/exchange/MockExchange";
import { Icon } from "@/components/Icon";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { refreshExchange } from "@/lib/exchanges";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Exchange", robots: { index: false } };

const STEPS = ["Requested", "Approved", "Completed"];

/** Exchange status (A3.12): states mirror the ERP client exchange. */
export default async function ExchangeDetail({ params }: PageProps<"/[lang]/account/exchange/[id]">) {
  const { id } = await params;
  const { session, orderWhere } = await accountScope(`/account/exchange/${id}`);
  const own = await db.exchangeRequest.findFirst({ where: { id, customerId: session.customerId, order: orderWhere } });
  if (!own) notFound();
  const x = (await refreshExchange(id))!;
  const at = x.state === "completed" ? 2 : x.state === "approved" ? 1 : 0;
  const oldShort = x.oldName.split(" · ")[0]!.split(" ").slice(-1)[0];
  const ended = x.state === "declined" || x.state === "cancelled";
  const message =
    x.state === "requested"
      ? "Requested. After-sales will check it and SMS you, usually within one business day."
      : x.state === "approved"
        ? `Approved. Bring the ${oldShort} and charger${x.difference > 0 ? "; pay the difference when you collect" : ""}.`
        : x.state === "completed"
          ? `Done. Your new ${x.newName.split(" · ")[0]} is yours and its warranty has started.`
          : (x.note ?? "This exchange didn't go ahead.");
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/devices" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h2">Exchange {x.number}</h2>
        {ended ? null : (
          <ol className="mini-steps" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} className={i < at || (i === at && i === STEPS.length - 1) ? "is-done" : i === at ? "is-now" : ""}>
                <span>{i < at || (i === at && i === STEPS.length - 1) ? <Icon name="check" /> : i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        )}
        <p className={`notice ${ended ? "notice-error" : x.state === "completed" ? "notice-success" : "notice-info"}`}>
          <Icon name={ended ? "xmark" : "check"} />
          <span>{message}</span>
        </p>
        <dl className="outcome-rows card" style={{ marginTop: 16 }}>
          <div>
            <dt>Swap</dt>
            <dd>
              {x.oldName} → {x.newName}
            </dd>
          </div>
          <div>
            <dt>Difference</dt>
            <dd>{x.difference > 0 ? `${formatKes(x.difference)} · M-Pesa at collection` : x.difference < 0 ? `${formatKes(-x.difference)} · Deed credit to you` : "None"}</dd>
          </div>
          <div>
            <dt>Old warranty</dt>
            <dd>{x.state === "completed" ? "ended at hand-over" : "ends at hand-over"}</dd>
          </div>
          <div>
            <dt>New warranty</dt>
            <dd>
              {x.newWarrantyMonths} months from hand-over · {x.newWarrantyBy === "deed" ? "Deed" : x.newWarrantyBy === "manufacturer" ? "manufacturer" : "partner"}
            </dd>
          </div>
        </dl>
        <p className="t-small t-muted" style={{ marginTop: 12 }}>
          <Link href="/account/exchange">All exchanges</Link>
        </p>
        {isMockMode() && process.env.SITE_ENV !== "production" && (x.state === "requested" || x.state === "approved") ? <MockExchange id={x.id} state={x.state} /> : null}
      </div>
    </div>
  );
}
