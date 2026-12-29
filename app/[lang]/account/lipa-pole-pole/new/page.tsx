import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { NewPlanForm } from "@/components/plans/NewPlanForm";
import { requirePhoneSession } from "@/lib/auth/session";
import { planTerms, specFor } from "@/lib/erp/plans";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: { title: "New savings plan", heading: "New plan", choose: "Choose what you're saving for on the", page: "Lipa Pole Pole page", orAny: ", or from any laptop's page." },
  sw: { title: "Mpango mpya wa akiba", heading: "Mpango mpya", choose: "Chagua unachowekea akiba kwenye", page: "ukurasa wa Lipa Pole Pole", orAny: ", au kutoka ukurasa wa laptop yoyote." },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/lipa-pole-pole/new">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function NewPlanPage({ params, searchParams }: PageProps<"/[lang]/account/lipa-pole-pole/new">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const sp = await searchParams;
  const productId = typeof sp.product === "string" ? sp.product : "";
  const session = await requirePhoneSession(`/account/lipa-pole-pole/new?product=${encodeURIComponent(productId)}`);
  const s = productId ? await specFor(productId) : null;
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/lipa-pole-pole" />
      <div className="card" style={{ maxWidth: 560, padding: 24 }}>
        <h2 className="t-h2" style={{ marginBottom: 4 }}>
          {t.heading}
        </h2>
        {s ? (
          <NewPlanForm
            productId={productId}
            price={s.price}
            specLabel={s.spec.label}
            specNote={s.spec.note}
            terms={planTerms().split("\n").map((x) => translateMessage(x, lang) ?? x).join("\n")}
            phone={session.customer.phone}
            months={Number(sp.months) || undefined}
          />
        ) : (
          <p className="t-body2">
            {t.choose} <Link href="/lipa-pole-pole">{t.page}</Link>
            {t.orAny}
          </p>
        )}
      </div>
    </div>
  );
}
