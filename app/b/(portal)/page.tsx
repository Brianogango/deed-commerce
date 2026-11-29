import Link from "next/link";

import { DecideButtons } from "@/components/business/Decide";
import { DecidedNotice } from "@/components/business/DecidedNotice";
import { formatKes } from "@/lib/format";
import type { RequestLine } from "@/lib/business/requests";
import { currentStep, type RouteStep } from "@/lib/business/routing";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { getBudgets, getCompany, getDevices, getInvoices, getQuotations } from "@/lib/erp/business";

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n % 1_000_000 ? 2 : 1).replace(/\.?0+$/, "")}m` : `${Math.round(n / 1000)}k`);

function greeting() {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Nairobi" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Business dashboard (A4.1): what the organisation is buying, waiting on and owes. */
export default async function BizDashboard({ searchParams }: PageProps<"/b">) {
  const s = await requireBiz("/b");
  const { decided } = await searchParams;
  const org = s.user.organisation;
  const linked = org.erpCompanyId;
  const [company, budgets, devices, quotations, invoices, requests] = await Promise.all([
    linked ? getCompany(linked) : null,
    linked ? getBudgets(linked) : [],
    linked ? getDevices(linked) : [],
    linked ? getQuotations(linked) : [],
    linked ? getInvoices(linked) : [],
    db.purchaseRequest.findMany({ where: { organisationId: org.id, state: { in: ["pending", "ordered"] } }, include: { requester: true }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  const toApprove = requests.filter((r) => r.state === "pending" && (r.route as unknown as RouteStep[])[currentStep(r.route as unknown as RouteStep[])]?.approverId === s.user.id);
  const ict = budgets.find((b) => b.department === "ICT");
  const covered = devices.filter((d) => d.warranty.status !== "expired").length;
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Nairobi" });
  const openInvoices = invoices.filter((i) => i.status !== "paid");

  return (
    <>
      <DecidedNotice organisationId={s.user.organisationId} number={typeof decided === "string" ? decided : undefined} />
      <p className="eyebrow">
        {month}
        {company ? ` · ${company.creditTermsDays}-day credit account` : ""}
      </p>
      <div className="biz-hello">
        <h1 className="t-display">
          {greeting()}, {s.user.name.split(" ")[0]}.
        </h1>
        <Link href="/b/requests/new" className="btn btn-secondary">
          + New purchase request
        </Link>
      </div>
      <div className="biz-stats">
        <div className="card biz-stat is-lead">
          <p className="eyebrow card-eyebrow">To approve</p>
          <p className="account-big">{toApprove.length}</p>
          <p className="t-small t-body2">{formatKes(toApprove.reduce((n, r) => n + r.total, 0))} waiting for you</p>
        </div>
        <div className="card biz-stat">
          <p className="eyebrow card-eyebrow">Credit available</p>
          <p className="account-big">{company ? k(company.creditLimit - company.creditUsed) : "—"}</p>
          {company ? (
            <>
              <div className="meter-track">
                <span style={{ width: `${Math.round((company.creditUsed / company.creditLimit) * 100)}%` }} />
              </div>
              <p className="t-small t-muted">
                of KES {k(company.creditLimit)} · {k(company.creditUsed)} used
              </p>
            </>
          ) : null}
        </div>
        <div className="card biz-stat">
          <p className="eyebrow card-eyebrow">ICT budget</p>
          <p className="account-big">{ict ? `${Math.round((ict.spent / ict.budget) * 100)}%` : "—"}</p>
          {ict ? (
            <>
              <div className="meter-track">
                <span style={{ width: `${Math.min(100, Math.round((ict.spent / ict.budget) * 100))}%` }} />
              </div>
              <p className="t-small t-muted">
                KES {k(ict.spent)} of {k(ict.budget)} this year
              </p>
            </>
          ) : null}
        </div>
        <div className="card biz-stat">
          <p className="eyebrow card-eyebrow">Under warranty</p>
          <p className="account-big">{covered}</p>
          <p className="t-small t-muted">{devices.filter((d) => /flicker|repair|fault/i.test(d.status)).length} need attention</p>
        </div>
      </div>
      <div className="account-lists">
        <section className="card account-list">
          <div className="section-head" style={{ marginBottom: 6 }}>
            <h2 className="t-h3">Requests in progress</h2>
            <Link href="/b/requests" className="text-link">
              All requests ›
            </Link>
          </div>
          {requests.length ? (
            <ul>
              {requests.map((r) => {
                const route = r.route as unknown as RouteStep[];
                const i = currentStep(route);
                const lines = r.lines as unknown as RequestLine[];
                return (
                  <li key={r.id} className="req-row">
                    <span>
                      <strong>
                        {r.number} · {r.reason}
                      </strong>
                      <span className="t-small t-muted">
                        {r.requester.name} · {r.state === "ordered" ? `order ${r.orderNumber}` : `needs ${route[i]?.position ?? "—"}`}
                      </span>
                    </span>
                    <span className="route-dots" aria-label={`${route.filter((x) => x.status === "approved").length} of ${route.length} approvals`}>
                      {route.map((st, j) => (
                        <span key={j} className={st.status === "approved" ? "is-done" : j === i ? "is-now" : ""} />
                      ))}
                    </span>
                    <span className="t-small t-muted req-items">{lines.map((l) => `${l.quantity} × ${l.name.split(" · ")[0]}`).join(", ")}</span>
                    <strong className="price">{formatKes(r.total)}</strong>
                    {r.state === "pending" && route[i]?.approverId === s.user.id ? <DecideButtons id={r.id} compact /> : <span className={`status-chip ${r.state === "ordered" ? "tone-info" : "tone-muted"}`}>{r.state === "ordered" ? "Ordered" : `With ${route[i]?.approverName?.split(" ")[0] ?? "—"}`}</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="t-body2">No open requests.</p>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 6 }}>
            From Deed
          </h2>
          <ul>
            {quotations.filter((q) => q.status === "ready" || q.status === "revised").slice(0, 2).map((q) => (
              <li key={q.number}>
                <span>
                  <strong>Quotation {q.number}</strong>
                  <span className="t-small t-muted">
                    {q.forText} · valid to {new Date(q.validTo).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                </span>
                <Link href="/b/quotations" className="text-link">
                  Review ↗
                </Link>
              </li>
            ))}
            <li>
              <span>
                <strong>Your catalogue</strong>
                <span className="t-small t-muted">Contract prices agreed with Deed</span>
              </span>
              <Link href="/b/catalogues" className="text-link">
                Open
              </Link>
            </li>
            {openInvoices.length ? (
              <li>
                <span>
                  <strong>Statement</strong>
                  <span className="t-small t-muted">
                    {openInvoices.length} open · {formatKes(openInvoices.reduce((n, i) => n + i.total, 0))}
                  </span>
                </span>
                <Link href="/b/statements" className="text-link">
                  Open
                </Link>
              </li>
            ) : null}
          </ul>
        </section>
      </div>
    </>
  );
}
