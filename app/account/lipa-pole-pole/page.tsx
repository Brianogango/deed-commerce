import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getPlan } from "@/lib/erp/plans";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Lipa Pole Pole", robots: { index: false } };

export default async function PlansPage() {
  const session = await requireSession("/account/lipa-pole-pole");
  const refs = await db.savingsPlan.findMany({ where: { customerId: session.customerId }, orderBy: { createdAt: "desc" } });
  const plans = (await Promise.all(refs.map(async (r) => ({ r, p: await getPlan(r.erpPlanId).catch(() => null) })))).filter((x) => x.p);
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/lipa-pole-pole" />
      <div className="account-lists">
        <section className="card account-list">
          <h2 className="t-h3" style={{ marginBottom: 8 }}>
            Your savings plans
          </h2>
          {plans.length ? (
            <ul>
              {plans.map(({ r, p }) => (
                <li key={r.id}>
                  <Link href={`/account/lipa-pole-pole/${r.id}`}>
                    <strong>{p!.spec.label}</strong>
                    <span className="t-small t-muted">
                      {formatKes(p!.saved)} of {formatKes(p!.target)} · {p!.number}
                    </span>
                  </Link>
                  <span className={`status-chip ${p!.state === "completed" ? "tone-success" : p!.state === "cancelled" ? "tone-muted" : "tone-info"}`}>{p!.state === "active" ? "Saving" : p!.state === "completed" ? "Paid" : "Cancelled"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">No plans yet.</p>
          )}
        </section>
        <section className="card account-list">
          <h2 className="t-h3">Start a plan</h2>
          <p className="t-body2" style={{ margin: "6px 0 14px" }}>
            Save for a laptop by M-Pesa, any amount from KES 500, and collect it the day it&apos;s paid. No interest, no credit check.
          </p>
          <Link href="/lipa-pole-pole" className="btn btn-secondary">
            Choose a laptop
          </Link>
        </section>
      </div>
    </div>
  );
}
