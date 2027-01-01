import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Countdown } from "@/components/Countdown";
import { Icon } from "@/components/Icon";
import { ProductGrid } from "@/components/ProductCard";
import { campaignTargets, availability, currentPrice, liveCampaign, oneCardPerModel, sortProducts } from "@/lib/catalog";
import { getLiveCampaigns, getProducts } from "@/lib/erp/client";
import { itemListLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/JsonLd";
import { type Lang, localePath, pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

// Cached for every visitor; made again at most once a minute (deals end by the clock), and at once when the ERP reports a change.
export const revalidate = 60;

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
  const [products, campaigns] = await Promise.all([getProducts(), getLiveCampaigns(now)]);
  const eligible = products.filter((p) => campaignTargets(p, campaigns, now));
  const campaign = liveCampaign(eligible, now);
  const deals = oneCardPerModel(
    sortProducts(
      eligible,
      "best",
      now,
    ),
    now,
  );

  // More ways to pay less, below the sale (and in its place when none is running): tested renewed laptops
  // under KES 30,000, and Lipa Pole Pole and trade-in. Real prices only; nothing here is called a discount.
  const dealIds = new Set(deals.map((p) => p.id));
  const value = oneCardPerModel(
    products
      .filter((p) => p.mode === "deed_renewed" && availability(p).orderable && !dealIds.has(p.id) && currentPrice(p, now) <= 30000)
      .sort((a, b) => currentPrice(a, now) - currentPrice(b, now)),
    now,
  ).slice(0, 8);
  const more = (
    <>
      {value.length ? (
        <section className="section" aria-labelledby="deals-value">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t.valueEyebrow}</p>
              <h2 className="t-h2" id="deals-value">
                {t.valueTitle}
              </h2>
            </div>
            <Link href="/c/laptops?max=30000" className="text-link">
              {t.valueAll} <Icon name="arrow-right" />
            </Link>
          </div>
          <ProductGrid products={value} now={now} />
        </section>
      ) : null}
      <section className="section deals-ways" aria-labelledby="deals-ways">
        <h2 className="t-h2" id="deals-ways">
          {t.waysTitle}
        </h2>
        <div className="deals-ways-grid">
          <Link href="/lipa-pole-pole" className="card deals-way">
            <Icon name="piggy-bank" />
            <strong>{t.wayLppTitle}</strong>
            <span className="t-small t-muted">{t.wayLppText}</span>
          </Link>
          <Link href="/trade-in" className="card deals-way">
            <Icon name="recycle" />
            <strong>{t.wayTradeTitle}</strong>
            <span className="t-small t-muted">{t.wayTradeText}</span>
          </Link>
        </div>
      </section>
    </>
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
        {more}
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
      {/* The cards' names are h3s, so the grid needs an h2 above it for the outline. */}
      <h2 className="visually-hidden">{t.dealsTitle}</h2>
      <ProductGrid products={deals} now={now} />
      {more}
      <JsonLd data={itemListLd(deals, (path) => localePath(lang, path))} />
    </div>
  );
}
