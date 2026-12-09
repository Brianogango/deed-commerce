import Link from "next/link";

import { RecentlyViewed } from "@/components/compare/RecentlyViewed";

import { Icon } from "@/components/Icon";
import { ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { ShelfArrows } from "@/components/ShelfArrows";
import { Slideshow } from "@/components/Slideshow";
import { productPosterCards, type ProductPosterCard } from "@/lib/campaign-posters";
import { activeCampaign, availability, discountPct, liveCampaign, productHref, sortProducts } from "@/lib/catalog";
import { getCampaigns, getMenu, getProducts, type StoreCampaign } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { formatDate, formatKes, formatTimeLeft } from "@/lib/format";
import { pageMeta } from "@/lib/i18n";
import { departmentHref } from "@/lib/nav";
import { pageLang } from "@/lib/i18n/request";

// Pre-built on the CDN; ERP webhooks refresh it within seconds of a change.
export const revalidate = 3600;

const QUICK_PICKS = [
  { key: "students", icon: "laptop", href: "/search?q=laptop+under+35k" },
  { key: "work", icon: "building", href: "/c/laptops?sort=best&condition=Renewed+%C2%B7+Grade+A" },
  { key: "under30", icon: "tag", href: "/c/laptops?max=30000" },
  { key: "i7", icon: "memory", href: "/search?q=core+i7" },
  { key: "gb16", icon: "memory", href: "/c/laptops?memory=16+GB" },
  { key: "today", icon: "store", href: "/c/laptops?today=1" },
] as const;

export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang } = await pageLang(params);
  return pageMeta(lang, "/");
}

function Shelf({ eyebrow, title, href, linkLabel, products, now }: { eyebrow: string; title: string; href: string; linkLabel: string; products: Product[]; now: number }) {
  if (!products.length) return null;
  const id = href.replace(/[^a-z0-9]+/gi, "-");
  return (
    <section className="section container" aria-labelledby={`shelf-${id}`}>
      <div className="section-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="t-h2" id={`shelf-${id}`}>
            {title}
          </h2>
        </div>
        <span className="section-actions">
          <Link href={href} className="text-link">
            {linkLabel} <Icon name="arrow-right" />
          </Link>
          <ShelfArrows target={`shelf-list-${id}`} prevIcon={<Icon name="chevron-left" />} nextIcon={<Icon name="chevron-right" />} />
        </span>
      </div>
      <div className="shelf" id={`shelf-list-${id}`}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} now={now} />
        ))}
      </div>
    </section>
  );
}

/**
 * A campaign's poster from the ERP (E-commerce → Promotions → Posters): the
 * phone picture on narrow screens, the wide one elsewhere. The text banner
 * stays the fallback when a campaign has no poster.
 */
function PosterSlide({ campaign, href }: { campaign: StoreCampaign; href: string }) {
  const { wide, phone, alt } = campaign.posters;
  const main = wide ?? phone!;
  return (
    <Link href={href} className="hero hero-poster">
      <h1 className="visually-hidden">{campaign.name}</h1>
      <picture>
        {wide && phone ? <source media="(max-width: 700px)" srcSet={phone.url} width={phone.width} height={phone.height} /> : null}
        <img src={main.url} alt={alt} width={main.width} height={main.height} fetchPriority="high" decoding="async" />
      </picture>
    </Link>
  );
}

/**
 * One product's poster (made in the ERP like the shop's Facebook posts) as a
 * whole hero slide: the poster at full height, never cropped since the price
 * is on it, over a soft blur of itself so the slide is filled edge to edge.
 * Tapping it opens the product's offer.
 */
function ProductPosterSlide({ card, heading }: { card: ProductPosterCard; heading?: string }) {
  return (
    <Link href={card.href} className="hero hero-poster hero-product-poster">
      {heading ? <h1 key="title" className="visually-hidden">{heading}</h1> : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative blur of the same picture */}
      <img key="backdrop" className="poster-backdrop" src={card.url} alt="" aria-hidden="true" width={card.width} height={card.height} decoding="async" />
      {/* eslint-disable-next-line @next/next/no-img-element -- the ERP serves posters sized and cached */}
      <img key="poster" className="poster-main" src={card.url} alt={card.alt} width={card.width} height={card.height} decoding="async" />
    </Link>
  );
}

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang, t: dict } = await pageLang(params);
  const t = dict.home;
  const [products, menu, campaigns] = await Promise.all([getProducts(), getMenu(), getCampaigns()]);
  const now = Date.now();
  const campaign = liveCampaign(products, now);
  // The live campaign's own poster first, else any live home-banner campaign that has one.
  const withPoster = campaigns.filter((c) => c.live && Date.parse(c.endsAt) > now && c.placements.includes("home_banner") && (c.posters.wide || c.posters.phone));
  const poster = withPoster.find((c) => c.campaignId === campaign?.id) ?? withPoster[0];
  const posterCards = productPosterCards(campaigns, products, now);
  const sellable = products.filter((p) => availability(p).orderable);

  const deals = sortProducts(sellable.filter((p) => activeCampaign(p, now)), "best", now).slice(0, 8);
  const renewed = sellable
    .filter((p) => p.mode === "deed_renewed")
    .sort((a, b) => (b.unit?.passport.testedAt ?? "").localeCompare(a.unit?.passport.testedAt ?? ""));
  const newInStock = sortProducts(sellable.filter((p) => p.mode === "new_stocked"), "best", now).slice(0, 8);
  const heroDeal = deals[0];
  const renewedDealBrands = [...new Set(deals.filter((p) => p.mode === "deed_renewed").map((p) => p.brand))];
  const freshUnit = renewed[0];

  const slides: { label: string; node: React.ReactNode }[] = [];

  // Each product poster from a live campaign is a slide of its own, first in the hero.
  const textHeroHasH1 = Boolean(poster || (campaign && heroDeal));
  posterCards.forEach((card, i) => {
    slides.push({
      label: card.label,
      node: <ProductPosterSlide key={card.key} card={card} heading={i === 0 && !textHeroHasH1 ? card.campaignName : undefined} />,
    });
  });

  if (poster) {
    slides.push({ label: poster.name, node: <PosterSlide key="poster" campaign={poster} href={poster.posters.link ?? "/deals"} /> });
  } else if (campaign && heroDeal) {
    const c = activeCampaign(heroDeal, now)!;
    slides.push({
      label: campaign.name,
      node: (
        <div className="hero hero-campaign">
          <div className="hero-copy">
            <p className="eyebrow">
              {t.campaignEyebrow(campaign.name, formatTimeLeft(campaign.endsAt, now, lang))}
            </p>
            <h1 className="t-display">
              {campaign.name.split(" ")[0]} <span className="outline">{campaign.name.split(" ").slice(1).join(" ")}</span>
            </h1>
            <p className="hero-sub">
              {renewedDealBrands.length ? t.campaignSubRenewed(campaign.maxPct, renewedDealBrands.join(lang === "sw" ? " na " : " and ")) : t.campaignSub(campaign.maxPct, campaign.count)}
            </p>
            <div className="action-row">
              <Link href="/deals" className="btn btn-primary btn-lg">
                {t.shopSale}
              </Link>
              <Link href="/deals" className="text-link on-dark">
                {t.seeDeals(campaign.count)} <Icon name="arrow-right" />
              </Link>
            </div>
          </div>
          <Link href={productHref(heroDeal)} className="hero-visual" aria-label={`${heroDeal.name}, ${formatKes(c.dealPrice)}`}>
            <div className="hero-well">
              <ProductImage product={heroDeal} sizes="(max-width: 900px) 80vw, 480px" priority />
            </div>
            <div className="hero-price-card">
              <span className="t-small t-muted">{heroDeal.brand} {heroDeal.name.split(" — ")[0]?.replace(heroDeal.brand, "").trim()}</span>
              <span className="price" style={{ fontSize: 24 }}>
                {formatKes(c.dealPrice)}
              </span>
              <span className="t-small">
                <span className="price-was">{formatKes(c.referencePrice)}</span>{" "}
                <span className="badge badge-grade-a" style={{ height: 20 }}>
                  −{discountPct(c)}%
                </span>
              </span>
            </div>
          </Link>
        </div>
      ),
    });
  }

  if (freshUnit?.unit) {
    const pp = freshUnit.unit.passport;
    const passed = pp.checks.filter((c) => c.passed).length;
    slides.push({
      label: t.testedThisWeek,
      node: (
        <div className="hero hero-light">
          <div className="hero-copy">
            <p className="eyebrow">{t.testedEyebrow(formatDate(pp.testedAt, lang), pp.serialMasked)}</p>
            <h2 className="t-display">{t.buyTested}</h2>
            <p className="hero-sub">{t.buyTestedSub}</p>
            <div className="action-row">
              <Link href={productHref(freshUnit)} className="btn btn-primary btn-lg">
                {t.seeLaptop}
              </Link>
              <Link href="/help/grades" className="text-link">
                {t.howWeGrade} <Icon name="arrow-right" />
              </Link>
            </div>
          </div>
          <div className="hero-passport card">
            <p className="eyebrow">{t.passport}</p>
            <p className="t-h3">{freshUnit.name.split(" — ")[0]}</p>
            <dl>
              <div>
                <dt>{t.grade}</dt>
                <dd>{pp.grade}</dd>
              </div>
              <div>
                <dt>{t.battery}</dt>
                <dd>{t.health(pp.batteryHealthPct)}</dd>
              </div>
              <div>
                <dt>{t.ssd}</dt>
                <dd>{t.health(pp.storageHealthPct)}</dd>
              </div>
              <div>
                <dt>{t.checks}</dt>
                <dd>{t.passed(passed, pp.checks.length)}</dd>
              </div>
            </dl>
          </div>
        </div>
      ),
    });
  }

  slides.push({
    label: t.services,
    node: (
      <div className="hero hero-navy">
        <div className="hero-copy">
          <p className="eyebrow">{t.servicesEyebrow}</p>
          <h2 className="t-display">{t.servicesTitle}</h2>
          <p className="hero-sub">{t.servicesSub}</p>
          <div className="action-row">
            <Link href="/services#quote" className="btn btn-primary btn-lg">
              {t.askQuote}
            </Link>
            <Link href="/services" className="text-link on-dark">
              {t.whatWeDo} <Icon name="arrow-right" />
            </Link>
          </div>
        </div>
        <div className="hero-icons" aria-hidden="true">
          <Icon name="headset" />
          <Icon name="video" />
          <Icon name="network-wired" />
          <Icon name="screwdriver-wrench" />
        </div>
      </div>
    ),
  });

  slides.push({
    label: t.business,
    node: (
      <div className="hero hero-light">
        <div className="hero-copy">
          <p className="eyebrow">{t.businessEyebrow}</p>
          <h2 className="t-display">{t.businessTitle}</h2>
          <p className="hero-sub">{t.businessSub}</p>
          <div className="action-row">
            <Link href="/business" className="btn btn-primary btn-lg">
              {t.businessCta}
            </Link>
          </div>
        </div>
        <div className="hero-icons light" aria-hidden="true">
          <Icon name="building" />
          <Icon name="laptop" />
          <Icon name="print" />
          <Icon name="shield-halved" />
        </div>
      </div>
    ),
  });

  return (
    <>
      <div className="container">
        <Slideshow
          slides={slides.map((s) => s.node)}
          labels={slides.map((s, i) => (slides.findIndex((x) => x.label === s.label) === i ? s.label : `${s.label} (${i + 1})`))}
          prevIcon={<Icon name="chevron-left" />}
          nextIcon={<Icon name="chevron-right" />}
        />

        <div className="chips chips-scroll quick-picks" aria-label={t.popular}>
          <span className="t-small t-muted" style={{ alignSelf: "center", marginRight: 4 }}>
            {t.popular}
          </span>
          {QUICK_PICKS.map((q) => (
            <Link key={q.key} href={q.href} className="chip">
              <Icon name={q.icon} />
              {t.quick[q.key]}
            </Link>
          ))}
        </div>
      </div>

      <section className="section container" aria-labelledby="departments">
        <p className="eyebrow">{t.deptEyebrow}</p>
        <h2 className="t-h2" id="departments" style={{ marginTop: 8 }}>
          {t.deptTitle}
        </h2>
        <ul className="dept-grid">
          {menu.departments.map((d) => (
            <li key={d.slug}>
              <Link href={departmentHref(d.slug, d.kind)} className="dept-tile">
                <span className="dept-circle">
                  <Icon name={d.icon} />
                </span>
                <strong>{d.name}</strong>
                <span className="t-small t-muted">{d.kind === "services" ? dict.chrome.requestQuote : dict.chrome.inStockCount(d.count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {campaign ? (
        <Shelf
          eyebrow={t.dealsEyebrow(campaign.name, formatTimeLeft(campaign.endsAt, now, lang))}
          title={t.dealsTitle}
          href="/deals"
          linkLabel={t.allDeals(campaign.count)}
          products={deals}
          now={now}
        />
      ) : null}

      <Shelf eyebrow={t.renewedEyebrow} title={t.renewedTitle} href="/c/laptops?category=renewed-laptops" linkLabel={t.allRenewed} products={renewed.slice(0, 8)} now={now} />

      <div className="container">
        <RecentlyViewed title={t.pickUp} limit={4} />
      </div>

      <section className="section container">
        <div className="banner">
          <div>
            <p className="eyebrow">{t.passport}</p>
            <h2 className="t-h2">{t.bannerTitle}</h2>
            <p className="t-body2" style={{ marginTop: 10, maxWidth: 520 }}>
              {t.bannerText}
            </p>
          </div>
          <Link href="/help/grades" className="btn btn-secondary">
            {t.readGrades}
          </Link>
        </div>
      </section>

      <Shelf eyebrow={t.newEyebrow} title={t.newTitle} href="/search?q=new" linkLabel={t.searchNew} products={newInStock} now={now} />

    </>
  );
}
