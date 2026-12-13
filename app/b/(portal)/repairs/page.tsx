import Link from "next/link";

import { needsSecondFactor } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import { erpReads, getCompanyRepairs } from "@/lib/erp/business";
import type { Repair, RepairState } from "@/lib/erp/repairs";
import { KES_NUMBER } from "@/lib/format";

const STATE: Record<RepairState, [string, string]> = {
  booked: ["Booked in", "tone-info"],
  diagnosing: ["Being diagnosed", "tone-info"],
  quote_ready: ["Quote to approve", "tone-warning"],
  approved: ["Approved", "tone-info"],
  in_repair: ["Being repaired", "tone-info"],
  ready: ["Ready", "tone-success"],
  collected: ["Returned", "tone-success"],
  declined: ["Quote declined", "tone-muted"],
  cancelled: ["Cancelled", "tone-muted"],
};
const DONE = new Set<RepairState>(["collected", "declined", "cancelled"]);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });

/**
 * Repairs: the workshop's jobs for the organisation's devices, read live from
 * the ERP. A quote is approved (and a repair invoice paid) on the ERP's repair
 * page; approvers, finance and administrators open it from here.
 */
export default async function BizRepairsPage() {
  const s = await requireBiz("/b/repairs");
  const id = s.user.organisation.erpCompanyId;
  const erp = erpReads();
  const data = id ? await erp.read("repairs", getCompanyRepairs(id), { jobs: [], requests: [] }) : { jobs: [], requests: [] };
  // Approving a repair quote spends company money: the same people who approve purchases.
  const mayDecide = needsSecondFactor(s.user.roles);
  const open = data.jobs.filter((j) => !DONE.has(j.state));
  const past = data.jobs.filter((j) => DONE.has(j.state));
  const action = (r: Repair) =>
    mayDecide ? (
      <a className={r.state === "quote_ready" ? "btn btn-primary btn-sm" : "text-link"} href={`/b/repairs/${encodeURIComponent(r.number)}/open`}>
        {r.state === "quote_ready" ? "Review quote ↗" : "Open ↗"}
      </a>
    ) : r.state === "quote_ready" ? (
      <span className="t-small t-muted">An approver reviews this</span>
    ) : null;
  const table = (rows: Repair[]) => (
    <div className="table-wrap" tabIndex={0}>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Repair</th>
            <th scope="col">Device</th>
            <th scope="col">Updated</th>
            <th scope="col">KES</th>
            <th scope="col">Status</th>
            <th scope="col">
              <span className="visually-hidden">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.number}>
              <td>
                <strong>{r.number}</strong>
              </td>
              <td>
                {r.device}
                {r.serialMasked ? <span className="t-small t-muted" style={{ display: "block" }}>{r.serialMasked}{r.reported ? ` · ${r.reported}` : ""}</span> : null}
              </td>
              <td>{day(r.updatedAt)}</td>
              <td>{r.quote ? KES_NUMBER.format(r.quote) : "—"}</td>
              <td>
                <span className={`status-chip ${STATE[r.state][1]}`}>{STATE[r.state][0]}</span>
              </td>
              <td style={{ whiteSpace: "nowrap" }}>{action(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      <div className="section-head" style={{ marginBottom: 16 }}>
        <h1 className="t-h1">Repairs</h1>
        <Link className="btn btn-outline" href="/b/devices">
          Book a repair
        </Link>
      </div>
      {erp.failed.length ? (
        <p className="notice notice-warning" role="status" style={{ marginBottom: 16 }}>
          We couldn&apos;t reach Deed&apos;s system just now, so your repairs can&apos;t be shown. Refresh in a minute.
        </p>
      ) : null}
      {data.requests.length ? (
        <section className="card stack-3" style={{ padding: 18, marginBottom: 16 }} aria-label="Collections to arrange">
          <h2 className="t-h3">Collections being arranged</h2>
          <ul className="t-body2" style={{ margin: 0, paddingLeft: 18 }}>
            {data.requests.map((q) => (
              <li key={q.number}>
                <strong>{q.number}</strong> · {q.subject} · asked {day(q.at)}
                {q.state === "answered" ? " · Deed replied, check your email or phone" : " · we'll call to arrange collection"}
              </li>
            ))}
          </ul>
          <p className="t-small t-muted">Each device appears below as its own repair once the workshop books it in.</p>
        </section>
      ) : null}
      {open.length ? table(open) : !data.requests.length && !erp.failed.length ? (
        <p className="notice notice-info">
          <span>
            No repairs in progress. To send devices in, select them under <Link href="/b/devices">Devices</Link> and press Request repair.
          </span>
        </p>
      ) : null}
      {past.length ? (
        <>
          <h2 className="t-h3" style={{ margin: "24px 0 8px" }}>
            Past repairs
          </h2>
          {table(past)}
        </>
      ) : null}
      <p className="t-small t-muted" style={{ marginTop: 12 }}>
        Each repair&apos;s quote is approved on Deed&apos;s repair page, and work starts only after approval. Repair invoices appear under <Link href="/b/statements">Statements</Link>.
      </p>
    </>
  );
}
