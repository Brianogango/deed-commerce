import Link from "next/link";

import { AgentDenied } from "@/components/AgentDenied";
import { Icon } from "@/components/Icon";
import { agentEarnings, GOLD_BADGE_COLLECTIONS } from "@/lib/agent-app";
import { COLLECTION_FEE, listParcels } from "@/lib/agents";
import { db } from "@/lib/db";
import { requireAgent } from "@/lib/agent-session";
import { getLocations } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { hoursOn, nairobiNow } from "@/lib/hours";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

/** Agent home (A5.2): the agent's day as a route board — what to hand over, what's arriving, what they've earned. */
export default async function AgentHome() {
  const { session, agent } = await requireAgent("/xpress/app");
  if (!agent) return <AgentDenied />;
  const [parcels, e, locations, passkeys] = await Promise.all([listParcels(agent), agentEarnings(agent, session.customer.phone), getLocations(), db.passkey.count({ where: { customerId: session.customerId } })]);
  const earnings = { totalKes: e.month.total, collections: e.month.collections, salesKes: e.month.salesKes };
  const payDay = e.nextPayout.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
  const point = locations.find((l) => l.id === agent.pointId);
  const today = point ? hoursOn(point.hours, nairobiNow().day) : null;
  const close = today ? `${String(Math.floor(today.close / 60)).padStart(2, "0")}:${String(today.close % 60).padStart(2, "0")}` : null;
  const arriving = parcels.filter((p) => p.stage === "expected");
  const waiting = parcels.filter((p) => p.stage === "ready");
  const dateLine = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Nairobi" });

  return (
    <>
      <p className="eyebrow">
        {dateLine} · {close ? `open until ${close}` : "closed today"}
      </p>
      <div className="agent-hello">
        <h1 className="t-display">Habari, {agent.firstName}.</h1>
        {agent.approved ? <span className="stock stock-success">Point approved · shown at checkout</span> : null}
      </div>
      {!passkeys ? (
        <p className="notice notice-warning">
          <strong>Protect your point and payouts.</strong> Add a passkey so only your phone can open this account, even if someone gets your SIM.{" "}
          <Link href="/account/security">Add a passkey ›</Link>
        </p>
      ) : null}
      <div className="agent-grid">
        <section className="card earn-card" aria-labelledby="earned">
          <p className="eyebrow" id="earned">
            Earned this month
          </p>
          <p className="earn-total">{formatKes(earnings.totalKes)}</p>
          <p className="t-small t-body2">
            {e.dueNet > 0 ? `KES ${e.dueNet.toLocaleString("en-KE")} is paid to your M-Pesa on ${payDay}, after withholding tax.` : "Paid weekly to your verified M-Pesa number once it falls due."}
          </p>
          <div className="earn-split">
            <div>
              <span>Collections</span>
              <strong>
                {earnings.collections} × KES {COLLECTION_FEE}
              </strong>
            </div>
            <div>
              <span>Sales · 1.5%</span>
              <strong>{formatKes(earnings.salesKes)}</strong>
            </div>
          </div>
          <div className="badge-row">
            <span className="t-small">Gold badge at {GOLD_BADGE_COLLECTIONS} collections</span>
            <strong className="t-small">
              {Math.min(earnings.collections, GOLD_BADGE_COLLECTIONS)} / {GOLD_BADGE_COLLECTIONS}
            </strong>
          </div>
          <div className="badge-track" role="progressbar" aria-label="Collections towards the gold badge" aria-valuemin={0} aria-valuemax={GOLD_BADGE_COLLECTIONS} aria-valuenow={Math.min(earnings.collections, GOLD_BADGE_COLLECTIONS)}>
            <span style={{ transform: `scaleX(${Math.min(1, earnings.collections / GOLD_BADGE_COLLECTIONS)})` }} />
          </div>
          <Link href="/xpress/app/earnings" className="btn btn-outline btn-block" style={{ marginTop: 14 }}>
            See my statement
          </Link>
        </section>
        <div className="agent-side">
          <section className="card do-now" aria-labelledby="do-now">
            <h2 className="t-h3" id="do-now">
              Do now
            </h2>
            <div className="do-tiles">
              <Link href="/xpress/app/scan" className="do-tile is-primary">
                <Icon name="box-open" />
                <strong>Scan parcels in</strong>
                <span>{arriving.length} arriving</span>
              </Link>
              <Link href="/xpress/app/parcels" className="do-tile">
                <Icon name="check" />
                <strong>Hand over</strong>
                <span>{waiting.length} waiting to collect</span>
              </Link>
              <Link href="/xpress/app/sell" className="do-tile">
                <Icon name="cart-shopping" />
                <strong>Sell</strong>
                <span>Share a link · earn 1.5%</span>
              </Link>
              <Link href="/xpress/app/leads/new" className="do-tile">
                <Icon name="user-plus" />
                <strong>Add a lead</strong>
                <span>A school asking for PCs?</span>
              </Link>
            </div>
          </section>
          <section className="card account-list" aria-labelledby="waiting">
            <div className="section-head" style={{ marginBottom: 6 }}>
              <h2 className="t-h3" id="waiting">
                Waiting to collect
              </h2>
              <Link href="/xpress/app/parcels" className="text-link">
                All {waiting.length} ›
              </Link>
            </div>
            {waiting.length ? (
              <ul>
                {waiting.slice(0, 4).map((p) => (
                  <li key={p.orderNumber}>
                    <span>
                      <strong>
                        {p.customer} · {p.orderNumber}
                      </strong>
                      <span className="t-small t-muted">{p.items}</span>
                    </span>
                    <Link href={`/xpress/app/parcels/${p.orderNumber}`} className="btn btn-primary btn-sm">
                      Hand over
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-body2">Nothing waiting right now.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
