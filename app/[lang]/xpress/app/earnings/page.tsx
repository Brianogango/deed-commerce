import { AgentDenied } from "@/components/AgentDenied";
import { MockPayout } from "@/components/agent/MockPayout";
import { agentEarnings, type EarningStatus } from "@/lib/agent-app";
import { requireAgent } from "@/lib/agent-session";
import { isMockMode } from "@/lib/erp/client";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const CHIP: Record<EarningStatus, [string, string]> = { pending: ["Pending", "tone-muted"], due: ["Due", "tone-info"], paid: ["Paid", "tone-success"], held: ["Held", "tone-warning"], cancelled: ["Cancelled", "tone-muted"] };

/** Earnings and payouts (A5.7): pending → due → paid. */
export default async function EarningsPage() {
  const { session, agent } = await requireAgent("/xpress/app/earnings");
  if (!agent) return <AgentDenied />;
  const e = await agentEarnings(agent, session.customer.phone);
  const month = new Date().toLocaleDateString("en-GB", { month: "long", timeZone: "Africa/Nairobi" });
  const payDay = e.nextPayout.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Africa/Nairobi" });
  return (
    <div className="stack-3">
      <h1 className="t-h2">Earnings · {month}</h1>
      <div className="earn-cards">
        <div className="earn-box">
          <p className="eyebrow">Pending</p>
          <strong>{KES.format(e.pending)}</strong>
          <span className="t-small t-muted">{e.pendingWhy}</span>
        </div>
        <div className="earn-box is-due">
          <p className="eyebrow">Due · pays {payDay}</p>
          <strong>{KES.format(e.due)}</strong>
          <span className="t-small">KES {KES.format(e.dueNet)} after withholding tax</span>
        </div>
      </div>
      {e.held ? (
        <p className="notice notice-warning">
          <span>KES {KES.format(e.held)} is held while Deed reviews a sale that matches your own details.</span>
        </p>
      ) : null}
      <div className="table-wrap" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">KES</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {e.lines.map((l) => (
              <tr key={l.key}>
                <td>
                  {l.label}
                  {l.why && l.status !== "due" ? <span className="t-small t-muted"> · {l.why}</span> : null}
                </td>
                <td>
                  <strong>{KES.format(l.kes)}</strong>
                </td>
                <td>
                  <span className={`status-chip ${CHIP[l.status][1]}`}>{CHIP[l.status][0]}</span>
                </td>
              </tr>
            ))}
            {!e.lines.length ? (
              <tr>
                <td colSpan={3}>Nothing yet. Hand-overs and sales through your links show here.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="t-small t-muted">Paid weekly to M-Pesa {e.payoutTo}, less 5% withholding tax. A returned order cancels its commission.</p>
      {isMockMode() && process.env.SITE_ENV !== "production" && e.due > 0 ? <MockPayout /> : null}
    </div>
  );
}
