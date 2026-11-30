import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { NewPlanForm } from "@/components/plans/NewPlanForm";
import { requireSession } from "@/lib/auth/session";
import { planTerms, specFor } from "@/lib/erp/plans";

export const metadata: Metadata = { title: "New savings plan", robots: { index: false } };

export default async function NewPlanPage({ searchParams }: PageProps<"/[lang]/account/lipa-pole-pole/new">) {
  const sp = await searchParams;
  const productId = typeof sp.product === "string" ? sp.product : "";
  const session = await requireSession(`/account/lipa-pole-pole/new?product=${productId}`);
  const s = productId ? await specFor(productId) : null;
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/lipa-pole-pole" />
      <div className="card" style={{ maxWidth: 560, padding: 24 }}>
        <h2 className="t-h2" style={{ marginBottom: 4 }}>
          New plan
        </h2>
        {s ? (
          <NewPlanForm
            productId={productId}
            price={s.price}
            specLabel={s.spec.label}
            specNote={s.spec.note}
            terms={planTerms()}
            phone={session.customer.phone}
            months={Number(sp.months) || undefined}
          />
        ) : (
          <p className="t-body2">
            Choose what you&apos;re saving for on the <Link href="/lipa-pole-pole">Lipa Pole Pole page</Link>, or from any laptop&apos;s page.
          </p>
        )}
      </div>
    </div>
  );
}
