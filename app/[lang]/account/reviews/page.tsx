import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { MockModerate } from "@/components/reviews/MockModerate";
import { Stars } from "@/components/reviews/Stars";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { reviewableItems } from "@/lib/reviews";

export const metadata: Metadata = { title: "Reviews", robots: { index: false } };

const STATUS = { PENDING: ["Being checked", "tone-info"], PUBLISHED: ["Published", "tone-success"], REJECTED: ["Not published", "tone-error"] } as const;

/** Your reviews (§12): things you've received and can review, and what you've written. */
export default async function ReviewsPage({ searchParams }: PageProps<"/[lang]/account/reviews">) {
  const { session, orderWhere } = await accountScope("/account/reviews");
  const [waiting, mine] = await Promise.all([reviewableItems(orderWhere), db.review.findMany({ where: { customerId: session.customerId, order: orderWhere }, orderBy: { createdAt: "desc" } })]);
  const sent = (await searchParams).sent === "1";
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/reviews" />
      {sent ? (
        <p className="notice notice-success" role="status" style={{ marginBottom: 16 }}>
          <span>Thanks. We&apos;ll check your review and publish it, usually within a day.</span>
        </p>
      ) : null}
      <div className="account-lists">
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            Waiting for your review
          </h2>
          {waiting.length ? (
            <ul>
              {waiting.map((i) => (
                <li key={i.id}>
                  <span>
                    <strong>{i.name}</strong>
                    <span className="t-small t-muted">Order {i.order.number}</span>
                  </span>
                  <Link href={`/account/reviews/new?item=${i.id}`} className="btn btn-outline btn-sm">
                    Review
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">Once you&apos;ve collected or received an order, you can review what you bought here.</p>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            Your reviews
          </h2>
          {mine.length ? (
            <ul>
              {mine.map((r) => (
                <li key={r.id} style={{ alignItems: "flex-start" }}>
                  <span>
                    <strong>{r.productName}</strong>
                    <Stars value={r.rating} />
                    <span className="t-small">{r.title}</span>
                    {r.status === "REJECTED" && r.rejectReason ? <span className="t-small t-muted">{r.rejectReason}</span> : null}
                    {mock && r.status === "PENDING" ? <MockModerate id={r.id} /> : null}
                  </span>
                  <span className={`status-chip ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">You haven&apos;t written a review yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}
