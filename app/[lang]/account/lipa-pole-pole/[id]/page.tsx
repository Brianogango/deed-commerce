import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { CancelPlan, MockPlan, TopUp } from "@/components/plans/PlanControls";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { getPlan, pendingRise } from "@/lib/erp/plans";
import { formatDate, formatKes } from "@/lib/format";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = { title: "My savings plan", robots: { index: false } };

/** My savings plan (A3.7). The balance is read from the ERP, never kept on the commerce side. */
export default async function PlanPage({ params }: PageProps<"/[lang]/account/lipa-pole-pole/[id]">) {
  const { id } = await params;
  const session = await requireSession(`/account/lipa-pole-pole/${id}`);
  const ref = await db.savingsPlan.findFirst({ where: { id, customerId: session.customerId } });
  if (!ref) notFound();
  const plan = await getPlan(ref.erpPlanId);
  if (!plan) notFound();
  const pct = Math.min(100, Math.round((plan.saved / plan.target) * 100));
  const left = Math.max(0, plan.target - plan.saved);
  const rise = pendingRise(plan);
  const drop = plan.lastPriceChange && plan.lastPriceChange.to < plan.lastPriceChange.from ? plan.lastPriceChange : null;
  const mock = isMockMode() && process.env.SITE_ENV !== "production";

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/lipa-pole-pole" />
      <div className="plan-layout">
        <div className="card plan-card">
          <p className="t-small t-muted">
            {plan.spec.label} · plan {plan.number}
          </p>
          <p className="plan-saved">
            {formatKes(plan.saved)} <span className="t-small t-muted">of {formatKes(plan.target)}</span>
          </p>
          <div className="meter-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Saved">
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="t-small t-body2">
            {pct}% saved · {plan.state === "completed" ? "paid in full" : `still to pay ${formatKes(left)}`}
          </p>
          <p className="t-small t-muted">{plan.spec.note}</p>
        </div>

        <div className="stack-4">
          {plan.state === "completed" ? (
            <div className="notice notice-success">
              <Icon name="check" />
              <span>
                <strong>Paid in full.</strong> We&apos;re allocating a unit that meets your specification{plan.allocatedOrderNumber ? ` (order ${plan.allocatedOrderNumber})` : ""}. Your collection code arrives by SMS.
              </span>
            </div>
          ) : plan.state === "cancelled" ? (
            <p className="notice notice-warning">This plan is cancelled. Your savings are being refunded to your M-Pesa.</p>
          ) : (
            <>
              {drop ? (
                <p className="notice notice-success">
                  <Icon name="check" />
                  <span>
                    <strong>Good news: the price dropped</strong> from {formatKes(drop.from)} to {formatKes(drop.to)}. Your target was lowered automatically.
                  </span>
                </p>
              ) : null}
              {rise ? (
                <div className="card" style={{ padding: 16 }}>
                  <strong>The price went up by {formatKes(rise)}.</strong>
                  <p className="t-small t-body2" style={{ margin: "4px 0 10px" }}>
                    Your target stays at {formatKes(plan.target)} until you choose:
                  </p>
                  <ul className="choice-list">
                    <li>Top up the difference: add {formatKes(rise)} to your next contributions.</li>
                    <li>
                      <Link href="/c/laptops">Choose another laptop</Link> for the amount saved.
                    </li>
                    <li>Cancel and get your savings back to M-Pesa.</li>
                  </ul>
                </div>
              ) : null}
              <dl className="outcome-rows card">
                <div>
                  <dt>Price today</dt>
                  <dd>{formatKes(plan.target + rise)}</dd>
                </div>
                <div>
                  <dt>Next contribution</dt>
                  <dd>
                    {formatKes(plan.schedule.amount)}
                    {plan.nextDueAt ? ` · ${formatDate(plan.nextDueAt)}` : ""}
                  </dd>
                </div>
              </dl>
              <TopUp id={ref.id} suggested={plan.schedule.amount} max={left} pending={Boolean(plan.pendingPaymentRef)} />
              <p className="t-small t-muted plan-links">
                <a href={whatsappLink(`Hello Deed, I'd like to change my savings plan ${plan.number}.`)}>Pause or change target</a> · <CancelPlan id={ref.id} />
              </p>
            </>
          )}
          {plan.contributions.length ? (
            <div className="card account-list">
              <h3 className="t-h3">Contributions</h3>
              <ul>
                {plan.contributions.map((c) => (
                  <li key={c.receipt}>
                    <span>
                      <strong>{formatKes(c.amount)}</strong>
                      <span className="t-small t-muted">
                        {formatDate(c.at)} · M-Pesa {c.receipt.slice(0, 4)}••••
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {mock && plan.state === "active" ? <MockPlan id={ref.id} pending={Boolean(plan.pendingPaymentRef)} /> : null}
        </div>
      </div>
    </div>
  );
}
