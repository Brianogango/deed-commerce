import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { mockDecideAction } from "@/app/[lang]/account/financing/actions";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { mockApplication } from "@/lib/erp/financing";
import { formatKes } from "@/lib/format";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Test pay-later partner", robots: { index: false } };

/**
 * Test sites only. Stands in for the financing partner's own application page
 * (A3.8): on the live site the customer applies on the partner's site, sees
 * the partner's terms there, and the partner decides. Deed shows no credit
 * terms of its own.
 */
export default async function PayLaterTestPage({ params }: PageProps<"/[lang]/checkout/paylater-test/[id]">) {
  if (!isMockMode() || process.env.SITE_ENV === "production") notFound();
  const { id } = await params;
  const session = await requireSession(`/checkout/paylater-test/${id}`);
  const app = await db.financingApplication.findFirst({ where: { erpApplicationId: id, customerId: session.customerId }, include: { order: true } });
  const sample = app ? mockApplication(id) : null;
  if (!app || !sample) notFound();
  return (
    <div className="container">
      <div className="card card-test stack-3" style={{ padding: 28 }}>
        <p className="eyebrow">Test site · financing partner stand-in</p>
        <h1 className="t-h2">{sample.partnerName}: apply to pay later</h1>
        <dl className="summary-rows">
          <div>
            <dt>Shop</dt>
            <dd>Deed Technologies · order {app.order.number}</dd>
          </div>
          <div className="summary-total">
            <dt>Amount</dt>
            <dd className="price">{formatKes(sample.total)}</dd>
          </div>
          <div>
            <dt>Sample terms</dt>
            <dd>20% deposit, then 6 monthly repayments to {sample.partnerName}</dd>
          </div>
        </dl>
        <p className="notice notice-warning">
          <span>This page only exists on test sites. On the live site you apply on the partner&apos;s own page and see their real terms there. Deed doesn&apos;t lend.</span>
        </p>
        {sample.state !== "submitted" ? (
          <p className="t-body2">This application has already been decided.</p>
        ) : (
          <div className="stack-2">
            <form action={mockDecideAction.bind(null, id, true)}>
              <button type="submit" className="btn btn-primary btn-lg btn-block">
                Approve application
              </button>
            </form>
            <form action={mockDecideAction.bind(null, id, false)}>
              <button type="submit" className="btn btn-outline btn-lg btn-block">
                Decline application
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
