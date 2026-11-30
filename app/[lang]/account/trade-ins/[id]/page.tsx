import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { MockTradeIn, OfferChoice } from "@/components/tradein/TradeInControls";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { tradeInStatus } from "@/lib/erp/tradeins";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Trade-in", robots: { index: false } };

const STEPS = ["Booked", "Inspected", "Accepted", "Settled"];

/** The account shows the inspected offer from the ERP for the customer to accept (A1.15). */
export default async function TradeInStatusPage({ params }: PageProps<"/[lang]/account/trade-ins/[id]">) {
  const { id } = await params;
  const session = await requireSession(`/account/trade-ins/${id}`);
  const t = await db.tradeInRequest.findFirst({ where: { id, customerId: session.customerId } });
  if (!t) notFound();
  const st = t.erpBuyBackId ? await tradeInStatus(t.erpBuyBackId).catch(() => null) : null;
  const state = st?.state ?? "booked";
  const at = { booked: 0, inspected: 1, accepted: 2, settled: 3, declined: 1 }[state];
  const mock = isMockMode() && process.env.SITE_ENV !== "production";

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/trade-ins" />
      <div className="card" style={{ maxWidth: 600, padding: 24 }}>
        <h2 className="t-h2">Trade-in {t.number}</h2>
        <p className="t-small t-muted">
          {t.brand} {t.model}
          {t.processor ? ` · ${t.processor}` : ""}
          {t.memory ? ` · ${t.memory}` : ""}
        </p>
        <ol className="mini-steps">
          {STEPS.map((s, i) => (
            <li key={s} className={i < at || (state === "settled" && i === 3) ? "is-done" : i === at ? "is-now" : ""}>
              <span>{i < at || (state === "settled" && i === 3) ? <Icon name="check" /> : i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        {state === "booked" ? (
          <>
            <div className="offer-card">
              <span className="t-small">Indicative · confirmed at inspection</span>
              <strong>{formatKes(t.indicativePrice ?? 0)}</strong>
              <span className="t-small">{t.settlement === "store_credit" ? "As store credit" : "By M-Pesa"}</span>
            </div>
            <p className="notice notice-info" style={{ marginTop: 14 }}>
              <Icon name="store" />
              <span>Bring it to the Deed shop or any Deed Xpress point with its charger, or hand it over when you collect an order. Remove any passwords; we wipe it either way.</span>
            </p>
          </>
        ) : state === "inspected" && st?.offerPrice ? (
          <>
            <p className="t-body2">{st.note ?? "Our technician has inspected your device."}</p>
            <div className="offer-card">
              <span className="t-small">Offer after inspection</span>
              <strong>{formatKes(st.offerPrice)}</strong>
              <span className="t-small">or {formatKes(st.storeCreditOffer ?? st.offerPrice)} as store credit</span>
            </div>
            <OfferChoice id={t.id} offer={st.offerPrice} credit={st.storeCreditOffer ?? st.offerPrice} />
          </>
        ) : state === "accepted" ? (
          <p className="notice notice-info">Accepted. {t.settlement === "store_credit" ? "Your store credit is being added." : "Your M-Pesa payment is on its way."}</p>
        ) : state === "settled" ? (
          <p className="notice notice-success">
            <Icon name="check" />
            <span>{st?.note ?? "Done."}</span>
          </p>
        ) : (
          <p className="notice notice-warning">You declined the offer. Collect your device from where you left it.</p>
        )}
        {mock && (state === "booked" || state === "accepted") ? <MockTradeIn id={t.id} label={state === "booked" ? "Technician inspects the device" : "Complete the settlement"} /> : null}
      </div>
    </div>
  );
}
