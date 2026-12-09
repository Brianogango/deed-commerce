import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Countdown } from "@/components/Countdown";
import { Icon } from "@/components/Icon";
import { PosterRow } from "@/components/PosterRow";
import { ProductGrid } from "@/components/ProductCard";
import { activeCampaign, liveCampaign, sortProducts } from "@/lib/catalog";
import { productPosterCards } from "@/lib/campaign-posters";
import { getCampaigns, getProducts } from "@/lib/erp/client";
import { itemListLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/JsonLd";
import { type Lang, pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/deals">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.pages.dealsTitle, description: t.pages.dealsDescription, ...pageMeta(lang, "/deals") };
}

function endDate(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleDateString(lang === "sw" ? "sw-KE" : "en-GB", { day: "numeric", month: "long", timeZone: "Africa/Nairobi" });
}

/**
 * Deals (A1.12): every product in the live campaign with its end date and
 * countdown. Reference prices are the price charged for at least 28 days
 * before the deal; the ERP sets both and checks the deal again at payment.
 */
export default async function DealsPage({ params }: PageProps<"/[lang]/deals">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.pages;
  const now = Date.now();
  const [products, campaigns] = await Promise.all([getProducts(), getCampaigns()]);
  const campaign = liveCampaign(products, now);
  const deals = sortProducts(
    products.filter((p) => activeCampaign(p, now)),
    "best",
    now,
  );

  if (!campaign || !deals.length) {
    return (
      <div className="container">
        <Breadcrumbs items={[{ name: t.dealsTitle, href: "/deals" }]} />
        <div className="state">
          <div className="state-mark">
            <Icon name="tag" />
          </div>
          <h1 className="t-h2">{t.noDeals}</h1>
          <p>{t.noDealsText}</p>
          <Link href="/c/laptops" className="btn btn-secondary">
            {t.browseLaptops}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.dealsTitle, href: "/deals" }]} />
      <header className="page-head">
        <div>
          <p className="eyebrow">{t.dealsTitle}</p>
          <h1 className="t-h1 page-head-title">
            {t.dealsEnds(campaign.name, endDate(campaign.endsAt, lang))}
          </h1>
          <p className="t-body2">{t.reference}</p>
        </div>
        <Countdown endsAt={campaign.endsAt} initialNow={now} label={t.endsIn} aria={t.endsInLabel} />
      </header>
      <PosterRow contained id="deals" eyebrow={campaign.name} title={d.home.postersTitle} cards={productPosterCards(campaigns, products, now)} />
      <ProductGrid products={deals} now={now} />
      <JsonLd data={itemListLd(deals)} />
    </div>
  );
}
