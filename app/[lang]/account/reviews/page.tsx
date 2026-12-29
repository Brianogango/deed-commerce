import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { MockModerate } from "@/components/reviews/MockModerate";
import { Stars } from "@/components/reviews/Stars";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { reviewableItems } from "@/lib/reviews";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Reviews",
    status: { PENDING: "Being checked", PUBLISHED: "Published", REJECTED: "Not published" },
    thanks: "Thanks. We'll check your review and publish it, usually within a day.",
    waiting: "Waiting for your review",
    order: (n: string) => `Order ${n}`,
    review: "Review",
    waitingEmpty: "Once you've collected or received an order, you can review what you bought here.",
    yours: "Your reviews",
    none: "You haven't written a review yet.",
  },
  sw: {
    title: "Maoni",
    status: { PENDING: "Yanakaguliwa", PUBLISHED: "Yamechapishwa", REJECTED: "Hayakuchapishwa" },
    thanks: "Asante. Tutakagua maoni yako na kuyachapisha, kwa kawaida ndani ya siku moja.",
    waiting: "Zinasubiri maoni yako",
    order: (n: string) => `Oda ${n}`,
    review: "Toa maoni",
    waitingEmpty: "Ukishachukua au kupokea oda, unaweza kutoa maoni kuhusu ulichonunua hapa.",
    yours: "Maoni yako",
    none: "Bado hujaandika maoni.",
  },
});
const TONE = { PENDING: "tone-info", PUBLISHED: "tone-success", REJECTED: "tone-error" } as const;

export async function generateMetadata({ params }: PageProps<"/[lang]/account/reviews">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Your reviews (§12): things you've received and can review, and what you've written. */
export default async function ReviewsPage({ params, searchParams }: PageProps<"/[lang]/account/reviews">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { session, orderWhere } = await accountScope("/account/reviews");
  const [waiting, mine] = await Promise.all([reviewableItems(orderWhere), db.review.findMany({ where: { customerId: session.customerId, order: orderWhere }, orderBy: { createdAt: "desc" } })]);
  const sent = (await searchParams).sent === "1";
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/reviews" />
      {sent ? (
        <p className="notice notice-success" role="status" style={{ marginBottom: 16 }}>
          <span>{t.thanks}</span>
        </p>
      ) : null}
      <div className="account-lists">
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            {t.waiting}
          </h2>
          {waiting.length ? (
            <ul>
              {waiting.map((i) => (
                <li key={i.id}>
                  <span>
                    <strong>{i.name}</strong>
                    <span className="t-small t-muted">{t.order(i.order.number)}</span>
                  </span>
                  <Link href={`/account/reviews/new?item=${i.id}`} className="btn btn-outline btn-sm">
                    {t.review}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="box-open" compact>{t.waitingEmpty}</EmptyState>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            {t.yours}
          </h2>
          {mine.length ? (
            <ul>
              {mine.map((r) => (
                <li key={r.id} style={{ alignItems: "flex-start" }}>
                  <span>
                    <strong>{r.productName}</strong>
                    <Stars value={r.rating} />
                    <span className="t-small">{r.title}</span>
                    {r.status === "REJECTED" && r.rejectReason ? <span className="t-small t-muted">{translateMessage(r.rejectReason, lang)}</span> : null}
                    {mock && r.status === "PENDING" ? <MockModerate id={r.id} /> : null}
                  </span>
                  <span className={`status-chip ${TONE[r.status]}`}>{t.status[r.status]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="star" compact>{t.none}</EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
