import Link from "next/link";

import { AgentDenied } from "@/components/AgentDenied";
import { Icon } from "@/components/Icon";
import { listParcels } from "@/lib/agents";
import { requireAgent } from "@/lib/agent-session";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

/** Incoming parcels (A5.4) and parcels ready for collection (A5.5). Unpaid orders are locked. */
export default async function ParcelsPage() {
  const { agent } = await requireAgent("/xpress/app/parcels");
  if (!agent) return <AgentDenied />;
  const parcels = await listParcels(agent);
  const arriving = parcels.filter((p) => p.stage === "expected");
  const ready = parcels.filter((p) => p.stage === "ready");
  const until = (d?: Date) => (d ? ` · until ${d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Africa/Nairobi" })}` : "");

  return (
    <>
      <h1 className="t-h1" style={{ margin: "8px 0 18px" }}>
        Parcels
      </h1>
      <section className="card account-list">
        <p className="eyebrow" style={{ color: "var(--muted)" }}>
          Arriving · {arriving.length}
        </p>
        {arriving.length ? (
          <ul>
            {arriving.map((p) => (
              <li key={p.orderNumber}>
                <span className="parcel-row">
                  <Icon name="box-open" />
                  <span>
                    <strong>{p.orderNumber}</strong>
                    <span className="t-small t-muted">
                      {p.items} · for {p.customer}
                    </span>
                  </span>
                </span>
                <span className="status-chip tone-muted">Expected</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-body2">No parcels on the way.</p>
        )}
        <p className="notice notice-warning" style={{ marginTop: 12 }}>
          <Icon name="shield-halved" />
          <span>Damaged or opened? Photograph it and refuse it; the rider takes it back.</span>
        </p>
        <Link href="/xpress/app/scan" className="btn btn-secondary btn-lg btn-block" style={{ marginTop: 12 }}>
          Scan parcel
        </Link>
      </section>
      <section className="card account-list" style={{ marginTop: 16 }}>
        <p className="eyebrow" style={{ color: "var(--muted)" }}>
          Ready for collection · {ready.length}
        </p>
        {ready.length ? (
          <ul>
            {ready.map((p) => (
              <li key={p.orderNumber}>
                {p.paid ? (
                  <Link href={`/xpress/app/parcels/${p.orderNumber}`} className="parcel-row">
                    <Icon name="box-open" />
                    <span>
                      <strong>{p.orderNumber}</strong>
                      <span className="t-small t-muted">
                        {p.items} · {p.customer}
                        {until(p.collectBy)}
                      </span>
                    </span>
                  </Link>
                ) : (
                  <span className="parcel-row">
                    <Icon name="box-open" />
                    <span>
                      <strong>{p.orderNumber}</strong>
                      <span className="t-small t-muted">{p.items} · cannot be released</span>
                    </span>
                  </span>
                )}
                <span className={`status-chip ${p.paid ? "tone-success" : "tone-error"}`}>{p.paid ? "Paid" : "Not paid"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-body2">Nothing waiting to be collected.</p>
        )}
      </section>
    </>
  );
}
