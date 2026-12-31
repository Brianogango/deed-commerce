import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { CancelPlan, MockPlan, TopUp } from "@/components/plans/PlanControls";
import { requireSession, sinceSignIn } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { mpesaPromptsOn } from "@/lib/erp/commerce";
import { getPlan, pendingRise } from "@/lib/erp/plans";
import { formatDate, formatKes } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "My savings plan",
    plan: (label: string, n: string) => `${label} · plan ${n}`,
    of: (a: string) => `of ${a}`,
    savedLabel: "Saved",
    pctSaved: (p: number) => `${p}% saved · `,
    paidInFull: "paid in full",
    stillToPay: (a: string) => `still to pay ${a}`,
    paidHead: "Paid in full.",
    allocating: (order: string) => ` We're allocating a unit that meets your specification${order ? ` (order ${order})` : ""}. Your collection code arrives by SMS.`,
    cancelled: "This plan is cancelled. Your savings are being refunded to your M-Pesa.",
    dropHead: "Good news: the price dropped",
    drop: (a: string, b: string) => ` from ${a} to ${b}. Your target was lowered automatically.`,
    riseHead: (a: string) => `The price went up by ${a}.`,
    stays: (a: string) => `Your target stays at ${a} until you choose:`,
    topUpDiff: (a: string) => `Top up the difference: add ${a} to your next contributions.`,
    another: "Choose another laptop",
    forSaved: " for the amount saved.",
    cancelBack: "Cancel and get your savings back to M-Pesa.",
    priceToday: "Price today",
    next: "Next contribution",
    pause: "Pause or change target",
    contributions: "Contributions",
  },
  sw: {
    title: "Mpango wangu wa akiba",
    plan: (label: string, n: string) => `${label} · mpango ${n}`,
    of: (a: string) => `kati ya ${a}`,
    savedLabel: "Akiba",
    pctSaved: (p: number) => `${p}% imewekwa · `,
    paidInFull: "imelipwa yote",
    stillToPay: (a: string) => `bado kulipa ${a}`,
    paidHead: "Imelipwa yote.",
    allocating: (order: string) => ` Tunakutengea kifaa kinachotimiza vipimo vyako${order ? ` (oda ${order})` : ""}. Namba yako ya kuchukua itakuja kwa SMS.`,
    cancelled: "Mpango huu umesitishwa. Akiba yako inarejeshwa kwenye M-Pesa yako.",
    dropHead: "Habari njema: bei imeshuka",
    drop: (a: string, b: string) => ` kutoka ${a} hadi ${b}. Lengo lako limepunguzwa moja kwa moja.`,
    riseHead: (a: string) => `Bei imepanda kwa ${a}.`,
    stays: (a: string) => `Lengo lako linabaki ${a} hadi uchague:`,
    topUpDiff: (a: string) => `Ongeza tofauti: weka ${a} zaidi kwenye michango yako ijayo.`,
    another: "Chagua laptop nyingine",
    forSaved: " kwa kiasi ulichoweka.",
    cancelBack: "Sitisha upate akiba yako kwenye M-Pesa.",
    priceToday: "Bei ya leo",
    next: "Mchango unaofuata",
    pause: "Simamisha au badilisha lengo",
    contributions: "Michango",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/lipa-pole-pole/[id]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** My savings plan (A3.7). The balance is read from the ERP, never kept on the commerce side. */
export default async function PlanPage({ params }: PageProps<"/[lang]/account/lipa-pole-pole/[id]">) {
  const { id } = await params;
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await requireSession(`/account/lipa-pole-pole/${id}`);
  const ref = await db.savingsPlan.findFirst({ where: { id, customerId: session.customerId, ...sinceSignIn(session) } });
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
            {t.plan(plan.spec.label, plan.number)}
          </p>
          <p className="plan-saved">
            {formatKes(plan.saved)} <span className="t-small t-muted">{t.of(formatKes(plan.target))}</span>
          </p>
          <div className="meter-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t.savedLabel}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="t-small t-body2">
            {t.pctSaved(pct)}
            {plan.state === "completed" ? t.paidInFull : t.stillToPay(formatKes(left))}
          </p>
          <p className="t-small t-muted">{plan.spec.note}</p>
        </div>

        <div className="stack-4">
          {plan.state === "completed" ? (
            <div className="notice notice-success">
              <Icon name="check" />
              <span>
                <strong>{t.paidHead}</strong>
                {t.allocating(plan.allocatedOrderNumber ?? "")}
              </span>
            </div>
          ) : plan.state === "cancelled" ? (
            <p className="notice notice-warning">{t.cancelled}</p>
          ) : (
            <>
              {drop ? (
                <p className="notice notice-success">
                  <Icon name="check" />
                  <span>
                    <strong>{t.dropHead}</strong>
                    {t.drop(formatKes(drop.from), formatKes(drop.to))}
                  </span>
                </p>
              ) : null}
              {rise ? (
                <div className="card" style={{ padding: 16 }}>
                  <strong>{t.riseHead(formatKes(rise))}</strong>
                  <p className="t-small t-body2" style={{ margin: "4px 0 10px" }}>
                    {t.stays(formatKes(plan.target))}
                  </p>
                  <ul className="choice-list">
                    <li>{t.topUpDiff(formatKes(rise))}</li>
                    <li>
                      <Link href="/c/laptops">{t.another}</Link>
                      {t.forSaved}
                    </li>
                    <li>{t.cancelBack}</li>
                  </ul>
                </div>
              ) : null}
              <dl className="outcome-rows card">
                <div>
                  <dt>{t.priceToday}</dt>
                  <dd>{formatKes(plan.target + rise)}</dd>
                </div>
                <div>
                  <dt>{t.next}</dt>
                  <dd>
                    {formatKes(plan.schedule.amount)}
                    {plan.nextDueAt ? ` · ${formatDate(plan.nextDueAt, lang)}` : ""}
                  </dd>
                </div>
              </dl>
              <TopUp id={ref.id} suggested={plan.schedule.amount} max={left} pending={Boolean(plan.pendingPaymentRef)} onPage={!mpesaPromptsOn()} />
              <p className="t-small t-muted plan-links">
                <a href={whatsappLink(`Hello Deed, I'd like to change my savings plan ${plan.number}.`)}>{t.pause}</a> · <CancelPlan id={ref.id} />
              </p>
            </>
          )}
          {plan.contributions.length ? (
            <div className="card account-list">
              <h3 className="t-h3">{t.contributions}</h3>
              <ul>
                {plan.contributions.map((c) => (
                  <li key={c.receipt}>
                    <span>
                      <strong>{formatKes(c.amount)}</strong>
                      <span className="t-small t-muted">
                        {formatDate(c.at, lang)} · {mpesaPromptsOn() ? "M-Pesa " : ""}{c.receipt.slice(0, 4)}••••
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
