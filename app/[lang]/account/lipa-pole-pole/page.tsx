import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { requireSession, sinceSignIn } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getPlan } from "@/lib/erp/plans";
import { formatKes } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Lipa Pole Pole",
    yours: "Your savings plans",
    of: (a: string, b: string, n: string) => `${a} of ${b} · ${n}`,
    saving: "Saving",
    paid: "Paid",
    cancelled: "Cancelled",
    none: "No plans yet.",
    start: "Start a plan",
    startText: "Save for a laptop by M-Pesa, any amount from KES {minTopUp}, and collect it the day it's paid. No interest, no credit check.",
    choose: "Choose a laptop",
  },
  sw: {
    title: "Lipa Pole Pole",
    yours: "Mipango yako ya akiba",
    of: (a: string, b: string, n: string) => `${a} kati ya ${b} · ${n}`,
    saving: "Inaweka akiba",
    paid: "Imelipwa",
    cancelled: "Imesitishwa",
    none: "Bado huna mpango.",
    start: "Anza mpango",
    startText: "Weka akiba ya laptop kwa M-Pesa, kiasi chochote kuanzia KES {minTopUp}, na uichukue siku utakapomaliza kulipa. Hakuna riba, hakuna ukaguzi wa mkopo.",
    choose: "Chagua laptop",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/lipa-pole-pole">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function PlansPage({ params }: PageProps<"/[lang]/account/lipa-pole-pole">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await requireSession("/account/lipa-pole-pole");
  const refs = await db.savingsPlan.findMany({ where: { customerId: session.customerId, ...sinceSignIn(session) }, orderBy: { createdAt: "desc" } });
  const plans = (await Promise.all(refs.map(async (r) => ({ r, p: await getPlan(r.erpPlanId).catch(() => null) })))).filter((x) => x.p);
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/lipa-pole-pole" />
      <div className="account-lists">
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            {t.yours}
          </h2>
          {plans.length ? (
            <ul>
              {plans.map(({ r, p }) => (
                <li key={r.id}>
                  <Link href={`/account/lipa-pole-pole/${r.id}`}>
                    <strong>{p!.spec.label}</strong>
                    <span className="t-small t-muted">
                      {t.of(formatKes(p!.saved), formatKes(p!.target), p!.number)}
                    </span>
                  </Link>
                  <span className={`status-chip ${p!.state === "completed" ? "tone-success" : p!.state === "cancelled" ? "tone-muted" : "tone-info"}`}>{p!.state === "active" ? t.saving : p!.state === "completed" ? t.paid : t.cancelled}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="piggy-bank" compact>{t.none}</EmptyState>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3">{t.start}</h2>
          <p className="t-body2" style={{ margin: "6px 0 14px" }}>
            {t.startText}
          </p>
          <Link href="/lipa-pole-pole" className="btn btn-secondary">
            {t.choose}
          </Link>
        </section>
      </div>
    </div>
  );
}
