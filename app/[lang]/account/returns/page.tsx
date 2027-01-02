import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { formatKes } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { RETURN_LABEL } from "@/lib/return-labels";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Returns",
    yours: "Your returns",
    order: (n: string) => `Order ${n}`,
    none: "No returns yet.",
    start: "Start a return",
    return: "Return",
    startEmpty: "Items you've collected in the last month appear here. Renewed laptops can be returned within {renewedDays} days, and sealed new items within {newDays}.",
  },
  sw: {
    title: "Kurudisha",
    yours: "Bidhaa ulizorudisha",
    order: (n: string) => `Oda ${n}`,
    none: "Bado hujarudisha chochote.",
    start: "Anza kurudisha",
    return: "Rudisha",
    startEmpty: "Bidhaa ulizochukua mwezi uliopita zinaonekana hapa. Laptop zilizopimwa upya zinaweza kurudishwa ndani ya siku {renewedDays}, na bidhaa mpya ambazo hazijafunguliwa ndani ya siku {newDays}.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/returns">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function ReturnsPage({ params }: PageProps<"/[lang]/account/returns">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const LABEL = RETURN_LABEL[lang];
  const { session, orderWhere } = await accountScope("/account/returns");
  const [returns, recent] = await Promise.all([
    db.returnRequest.findMany({ where: { order: orderWhere }, include: { order: true, lines: { include: { orderItem: true } } }, orderBy: { createdAt: "desc" } }),
    db.order.findMany({
      where: { ...orderWhere, state: { in: ["COLLECTED", "DELIVERED", "COMPLETED", "PARTLY_REFUNDED", "RETURN_REQUESTED"] }, updatedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
      include: { items: true },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/returns" />
      <div className="account-lists">
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            {t.yours}
          </h2>
          {returns.length ? (
            <ul>
              {returns.map((r) => (
                <li key={r.id}>
                  <Link href={`/account/returns/${r.id}`}>
                    <strong>
                      {r.number} · {r.lines[0]?.orderItem.name.split(" · ")[0]}
                      {r.lines.length > 1 ? ` +${r.lines.length - 1}` : ""}
                    </strong>
                    <span className="t-small t-muted">
                      {t.order(r.order.number)}
                      {r.refundAmount ? ` · ${formatKes(r.refundAmount)}` : ""}
                    </span>
                  </Link>
                  <span className={`status-chip ${r.state === "REFUNDED" || r.state === "REPLACED" ? "tone-success" : r.state === "DECLINED" ? "tone-error" : "tone-info"}`}>{LABEL[r.state]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="rotate-left" compact>{t.none}</EmptyState>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            {t.start}
          </h2>
          {recent.length ? (
            <ul>
              {recent.map((o) => (
                <li key={o.id}>
                  <span>
                    <strong>{o.items[0]?.name.split(" · ")[0]}{o.items.length > 1 ? ` +${o.items.length - 1}` : ""}</strong>
                    <span className="t-small t-muted">{o.number}</span>
                  </span>
                  <Link href={`/account/returns/new?order=${o.number}`} className="btn btn-outline btn-sm">
                    {t.return}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">{t.startEmpty}</p>
          )}
        </section>
      </div>
    </div>
  );
}
