import Link from "next/link";

import type { RequestLine } from "@/lib/business/requests";
import { currentStep, type RouteStep } from "@/lib/business/routing";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { KES_NUMBER } from "@/lib/format";

const STATE = { pending: ["Awaiting approval", "tone-warning"], ordered: ["Ordered", "tone-info"], declined: ["Declined", "tone-error"], delivered: ["Delivered", "tone-success"], cancelled: ["Cancelled by Deed", "tone-muted"] } as Record<string, [string, string]>;

export default async function RequestsPage({ searchParams }: PageProps<"/b/requests">) {
  const s = await requireBiz("/b/requests");
  const { created, ordered, next } = await searchParams;
  const reqs = await db.purchaseRequest.findMany({ where: { organisationId: s.user.organisationId }, include: { requester: true }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <>
      <div className="section-head">
        <h1 className="t-h1">Requests</h1>
        <Link href="/b/requests/new" className="btn btn-secondary">
          + New request
        </Link>
      </div>
      {typeof created === "string" ? (
        typeof ordered === "string" ? (
          <p className="notice notice-success" style={{ marginBottom: 14 }}>
            Request {created} approved and placed as order {ordered}.{" "}
            {next === "credit"
              ? "It is over the credit you have left, so Deed's finance team confirms it before it is prepared. "
              : next === "pay"
                ? "Pay its proforma to have it prepared. "
                : next === "quote"
                  ? "Deed sales confirm the price first. "
                  : ""}
            <Link href="/b/orders">{next === "pay" ? "Pay under Orders and LPOs" : "See it under Orders and LPOs"}</Link>
          </p>
        ) : (
          <p className="notice notice-success" style={{ marginBottom: 14 }}>Request {created} submitted. Approvers have been notified.</p>
        )
      ) : null}
      <div className="table-wrap" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Request</th>
              <th scope="col">Requester</th>
              <th scope="col">Items</th>
              <th scope="col">KES</th>
              <th scope="col">Route</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {reqs.map((r) => {
              const route = r.route as unknown as RouteStep[];
              const i = currentStep(route);
              const lines = r.lines as unknown as RequestLine[];
              const [label, tone] = STATE[r.state] ?? [r.state, "tone-muted"];
              return (
                <tr key={r.id}>
                  <td>
                    <strong>{r.number}</strong>
                    <span className="t-small t-muted" style={{ display: "block" }}>
                      {r.reason}
                    </span>
                  </td>
                  <td>{r.requester.name}</td>
                  <td>{lines.map((l) => `${l.quantity} × ${l.name.split(" · ")[0]}`).join(", ")}</td>
                  <td>
                    <strong>{KES_NUMBER.format(r.total)}</strong>
                  </td>
                  <td className="t-small">
                    {route.map((st, j) => (
                      <span key={j} style={{ display: "block", color: st.status === "approved" ? "var(--success)" : j === i && r.state === "pending" ? "var(--ink)" : "var(--muted)" }}>
                        {st.status === "approved" ? "✓" : st.status === "asked" ? "?" : st.status === "declined" ? "✕" : "·"} {st.position}: {st.approverName ?? "nobody can approve"}
                        {st.standingInFor ? ` (for ${st.standingInFor})` : ""}
                        {st.own ? " (only approver)" : ""}
                        {st.note ? ` — “${st.note}”` : ""}
                      </span>
                    ))}
                  </td>
                  <td>
                    <span className={`status-chip ${tone}`}>{label}</span>
                    {r.orderNumber ? <span className="t-small t-muted" style={{ display: "block" }}>{r.orderNumber}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!reqs.length ? <p className="t-body2" style={{ marginTop: 12 }}>No requests yet.</p> : null}
    </>
  );
}
