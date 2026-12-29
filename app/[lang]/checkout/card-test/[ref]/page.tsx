import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { mockCardAction } from "@/app/[lang]/checkout/actions";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Test card payment", robots: { index: false } };

/**
 * Test sites only. Stands in for the card provider's hosted page so the card
 * flow can be tried end to end. It collects no card details: on a live site the
 * customer is on the provider's own page, which Deed never sees (§6).
 */
export default async function CardTestPage({ params }: PageProps<"/[lang]/checkout/card-test/[ref]">) {
  if (!isMockMode() || process.env.SITE_ENV === "production") notFound();
  const { ref } = await params;
  const session = await requireSession(`/checkout/card-test/${ref}`);
  const pay = await db.payment.findFirst({ where: { erpPaymentRef: ref, method: "CARD", order: { customerId: session.customerId } }, include: { order: true } });
  if (!pay) notFound();
  const done = pay.status !== "PENDING";
  return (
    <div className="container">
      <div className="card card-test stack-3" style={{ padding: 28 }}>
        <p className="eyebrow">Test site · card provider stand-in</p>
        <h1 className="t-h2">Pay Deed Technologies</h1>
        <dl className="summary-rows">
          <div>
            <dt>Order</dt>
            <dd>{pay.order.number}</dd>
          </div>
          <div className="summary-total">
            <dt>Amount</dt>
            <dd className="price">{formatKes(pay.amount)}</dd>
          </div>
        </dl>
        <p className="notice notice-warning">
          <span>This page only exists on test sites. On the live site you enter your card on the payment provider&apos;s own page; no card details are typed here.</span>
        </p>
        {done ? (
          <p className="t-body2">This attempt has already ended.</p>
        ) : (
          <div className="stack-2">
            <form action={mockCardAction.bind(null, ref, "booked")}>
              <button type="submit" className="btn btn-primary btn-lg btn-block">
                Approve payment
              </button>
            </form>
            <form action={mockCardAction.bind(null, ref, "cancelled")}>
              <button type="submit" className="btn btn-outline btn-lg btn-block">
                Decline card
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
