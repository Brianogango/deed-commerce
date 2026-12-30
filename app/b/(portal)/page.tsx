import Link from "next/link";

import { DecideButtons } from "@/components/business/Decide";
import { DecidedNotice } from "@/components/business/DecidedNotice";
import { formatKes } from "@/lib/format";
import type { RequestLine } from "@/lib/business/requests";
import { currentStep, type RouteStep } from "@/lib/business/routing";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { creditHasLimit, erpReads, getCompany, getDevices, getInvoices, getQuotations, PAID_ORDERS_FOR_CREDIT, paysUpfront } from "@/lib/erp/business";

/** Short money for the tiles: 1.25m, 480k, and small amounts in full (never "0k"). */
const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n % 1_000_000 ? 2 : 1).replace(/\.?0+$/, "")}m` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.max(0, Math.round(n))));

function greeting() {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Nairobi" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Business dashboard (A4.1): what the organisation is buying, waiting on and owes. */
export default async function BizDashboard({ searchParams }: PageProps<"/b">) {
  const s = await requireBiz("/b");
  const { decided, reset } = await searchParams;
  const org = s.user.organisation;
  const linked = org.erpCompanyId;
  // A slow or unreachable ERP leaves its figures out with a note, not an error page.
  const erp = erpReads();
  const [company, devices, quotations, invoices, requests] = await Promise.all([
    linked ? erp.read("company", getCompany(linked), null) : null,
    linked ? erp.read("devices", getDevices(linked), []) : [],
    linked ? erp.read("quotations", getQuotations(linked), []) : [],
    linked ? erp.read("invoices", getInvoices(linked), []) : [],
    db.purchaseRequest.findMany({ where: { organisationId: org.id, state: { in: ["pending", "ordered"] } }, include: { requester: true }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);
  const toApprove = requests.filter((r) => r.state === "pending" && (r.route as unknown as RouteStep[])[currentStep(r.route as unknown as RouteStep[])]?.approverId === s.user.id);
  const covered = devices.filter((d) => d.warranty.status !== "expired").length;
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Nairobi" });
  const openInvoices = invoices.filter((i) => i.status !== "paid");
  const upfront = company ? paysUpfront(company) : true;
  const missing = new Set(erp.failed);
  const isAdmin = s.user.roles.includes("admin");
  // Getting started: shown to administrators until the organisation has placed its first order.
  const [teamCount, inviteCount, everOrdered] = isAdmin
    ? await Promise.all([
        db.businessUser.count({ where: { organisationId: org.id, active: true } }),
        db.businessInvite.count({ where: { organisationId: org.id } }),
        db.purchaseRequest.count({ where: { organisationId: org.id, state: { in: ["ordered", "delivered"] } } }),
      ])
    : [0, 0, 1];
  const steps = [
    { done: true, text: "Create your business account", href: null },
    { done: Boolean(s.user.totpEnabledAt), text: "Turn on your authenticator app", href: "/b/security/setup?next=/b" },
    { done: teamCount + inviteCount > 1, text: "Invite your team: requesters, approvers and finance", href: "/b/settings" },
    { done: Boolean(org.address), text: "Add your registered office and delivery addresses", href: "/b/company" },
    { done: org.status === "active", text: "Deed approves your organisation (usually within one working day)", href: null },
    { done: everOrdered > 0, text: "Raise your first purchase request. First orders are paid upfront by M-Pesa or bank", href: org.status === "active" ? "/b/requests/new" : null },
  ];

  return (
    <>
      <DecidedNotice organisationId={s.user.organisationId} number={typeof decided === "string" ? decided : undefined} />
      {reset ? (
        <p className="notice notice-success" style={{ marginBottom: 16 }}>
          Your password is changed. Any other devices were signed out.
        </p>
      ) : null}
      <div className="biz-hello">
        {/* The company and role are the eyebrow above every portal page; the month and terms sit under the greeting. */}
        <div>
          <h1 className="t-display">
            {greeting()}, {s.user.name.split(" ")[0]}.
          </h1>
          <p className="t-small t-muted biz-hello-sub">
            {month}
            {company ? (upfront ? " · paying upfront" : ` · ${company.creditTermsDays}-day credit account`) : ""}
          </p>
        </div>
        <Link href="/b/requests/new" className="btn btn-secondary">
          + New purchase request
        </Link>
      </div>
      {missing.size ? (
        <p className="notice notice-warning" role="status" style={{ marginBottom: 16 }}>
          We couldn&apos;t reach Deed&apos;s system just now, so your credit, devices, quotations and statement may be missing below. Refresh in a minute.
        </p>
      ) : null}
      {isAdmin && steps.some((x) => !x.done) ? (
        <section className="card stack-3" style={{ padding: 18, marginBottom: 18 }} aria-labelledby="getting-started">
          <h2 className="t-h3" id="getting-started">
            Getting started · {steps.filter((x) => x.done).length} of {steps.length} done
          </h2>
          <ol className="biz-steps">
            {steps.map((x) => (
              <li key={x.text} className={x.done ? "is-done" : ""}>
                <span className="mark" aria-hidden="true">
                  {x.done ? "✓" : ""}
                </span>
                <span>
                  {x.href && !x.done ? <Link href={x.href}>{x.text}</Link> : x.text}
                  <span className="visually-hidden">{x.done ? " (done)" : " (to do)"}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      <div className="biz-stats">
        <div className="card biz-stat is-lead">
          <p className="eyebrow card-eyebrow">To approve</p>
          <p className="account-big">{toApprove.length}</p>
          <p className="t-small t-body2">{formatKes(toApprove.reduce((n, r) => n + r.total, 0))} waiting for you</p>
        </div>
        {missing.has("company") ? (
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Company credit</p>
            <p className="account-big">—</p>
            <p className="t-small t-muted">Not available right now</p>
          </div>
        ) : company && !upfront && !creditHasLimit(company) ? (
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Company credit</p>
            <p className="account-big">No limit</p>
            <p className="t-small t-muted">
              Pay within {company.creditTermsDays} days · {k(company.creditUsed)} in use
              {company.overdue > 0 ? ` · ${k(company.overdue)} overdue` : ""}
            </p>
          </div>
        ) : company && !upfront ? (
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Credit available</p>
            <p className="account-big">{k(Math.max(0, company.creditLimit - company.creditUsed))}</p>
            <div className="meter-track">
              <span style={{ width: `${Math.min(100, Math.round((company.creditUsed / company.creditLimit) * 100))}%` }} />
            </div>
            <p className="t-small t-muted">
              of KES {k(company.creditLimit)} · {k(company.creditUsed)} used
            </p>
          </div>
        ) : (
          <div className="card biz-stat">
            <p className="eyebrow card-eyebrow">Company credit</p>
            <p className="account-big">
              {Math.min(company?.paidOrders ?? 0, PAID_ORDERS_FOR_CREDIT)} of {PAID_ORDERS_FOR_CREDIT}
            </p>
            <p className="t-small t-muted">
              {company?.creditApplication?.status === "under_review" ? (
                "Application with Deed"
              ) : (company?.paidOrders ?? 0) >= PAID_ORDERS_FOR_CREDIT ? (
                <Link href="/b/credit">Apply for credit ›</Link>
              ) : (
                "paid orders before you can apply for credit"
              )}
            </p>
          </div>
        )}
        <div className="card biz-stat">
          <p className="eyebrow card-eyebrow">Under warranty</p>
          <p className="account-big">{missing.has("devices") ? "—" : covered}</p>
          <p className="t-small t-muted">{missing.has("devices") ? "Not available right now" : `${devices.filter((d) => /flicker|repair|fault/i.test(d.status)).length} need attention`}</p>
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
                    {q.forText} · valid to {new Date(q.validTo).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" })}
                  </span>
                </span>
                <Link href="/b/quotations" className="text-link">
                  Review ↗
                </Link>
              </li>
            ))}
            <li>
              <span>
                <strong>Price list</strong>
                <span className="t-small t-muted">Everything on Deed&apos;s store, at store prices</span>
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
