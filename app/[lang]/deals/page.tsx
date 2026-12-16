import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Countdown } from "@/components/Countdown";
import { Icon } from "@/components/Icon";
import { ProductGrid } from "@/components/ProductCard";
import { activeCampaign, availability, currentPrice, liveCampaign, oneCardPerModel, sortProducts } from "@/lib/catalog";
import { getLiveCampaigns, getProducts } from "@/lib/erp/client";
import { whatsappLink } from "@/lib/site";
import { itemListLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/JsonLd";
import { type Lang, localePath, pageMeta } from "@/lib/i18n";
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
  const products = await getProducts();
  const campaign = liveCampaign(products, now);
  const deals = oneCardPerModel(
    sortProducts(
      products.filter((p) => activeCampaign(p, now)),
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

  // A sale is running but none of its units can be shown (all sold, untested, or under the grade rules):
  // say so, with its end date, instead of "No deals running" while the ERP shows it live.
  const running = !campaign || !deals.length ? (await getLiveCampaigns(now).catch(() => [])).sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt))[0] : undefined;
  if (running) {
    const until = endDate(running.endsAt, lang);
    return (
      <div className="container">
        <Breadcrumbs items={[{ name: t.dealsTitle, href: "/deals" }]} />
        <header className="page-head">
          <div>
            <p className="eyebrow">{t.dealsTitle}</p>
            <h1 className="t-h1 page-head-title">{t.saleSoldOut(running.name)}</h1>
            <p className="t-body2">{t.saleSoldOutText(until)}</p>
            <div className="action-row" style={{ marginTop: 12 }}>
              <a className="btn btn-secondary" href={whatsappLink(t.saleSoldOutMessage(running.name))}>
                <Icon name="comment" /> {t.saleSoldOutAsk}
              </a>
              <Link href="/c/laptops" className="btn btn-outline">
                {t.browseLaptops}
              </Link>
            </div>
          </div>
          <Countdown endsAt={running.endsAt} initialNow={now} label={t.endsIn} aria={t.endsInLabel} />
        </header>
        {more}
      </div>
    );
  }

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
      <ProductGrid products={deals} now={now} />
      {more}
      <JsonLd data={itemListLd(deals, (path) => localePath(lang, path))} />
    </div>
  );
}
