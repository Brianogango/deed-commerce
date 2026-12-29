import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { requireSession, sinceSignIn } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatKes } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Trade-ins",
    yours: "Your trade-ins",
    indicative: (n: string, a: string) => `${n} · indicative ${a}`,
    none: "No trade-ins yet.",
    tradeIn: "Trade in a device",
    text: "Get an offer in a minute; take store credit (+10%) or M-Pesa after inspection.",
    offer: "Get an offer",
  },
  sw: {
    title: "Kubadilisha vifaa",
    yours: "Vifaa ulivyoleta",
    indicative: (n: string, a: string) => `${n} · makadirio ${a}`,
    none: "Bado hujaleta kifaa.",
    tradeIn: "Leta kifaa ubadilishe",
    text: "Pata bei kwa dakika moja; chukua salio la duka (+10%) au M-Pesa baada ya ukaguzi.",
    offer: "Pata bei",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/trade-ins">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function TradeInsPage({ params }: PageProps<"/[lang]/account/trade-ins">) {
  const { lang } = await pageLang(params);
  const tx = T[lang];
  const session = await requireSession("/account/trade-ins");
  const trades = await db.tradeInRequest.findMany({ where: { customerId: session.customerId, ...sinceSignIn(session) }, orderBy: { createdAt: "desc" } });
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/trade-ins" />
      <div className="account-lists">
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            {tx.yours}
          </h2>
          {trades.length ? (
            <ul>
              {trades.map((t) => (
                <li key={t.id}>
                  <Link href={`/account/trade-ins/${t.id}`}>
                    <strong>
                      {t.brand} {t.model}
                    </strong>
                    <span className="t-small t-muted">
                      {tx.indicative(t.number ?? "", formatKes(t.indicativePrice ?? 0))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="arrow-right-arrow-left" compact>{tx.none}</EmptyState>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3">{tx.tradeIn}</h2>
          <p className="t-body2" style={{ margin: "6px 0 14px" }}>
            {tx.text}
          </p>
          <Link href="/trade-in" className="btn btn-secondary">
            {tx.offer}
          </Link>
        </section>
      </div>
    </div>
  );
}
