import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Trade-ins", robots: { index: false } };

export default async function TradeInsPage() {
  const session = await requireSession("/account/trade-ins");
  const trades = await db.tradeInRequest.findMany({ where: { customerId: session.customerId }, orderBy: { createdAt: "desc" } });
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/trade-ins" />
      <div className="account-lists">
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            Your trade-ins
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
                      {t.number} · indicative {formatKes(t.indicativePrice ?? 0)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">No trade-ins yet.</p>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3">Trade in a device</h2>
          <p className="t-body2" style={{ margin: "6px 0 14px" }}>
            Get an offer in a minute; take store credit (+10%) or M-Pesa after inspection.
          </p>
          <Link href="/trade-in" className="btn btn-secondary">
            Get an offer
          </Link>
        </section>
      </div>
    </div>
  );
}
