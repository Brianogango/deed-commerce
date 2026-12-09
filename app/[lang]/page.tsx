import Link from "next/link";

import { CampaignPoster } from "@/components/CampaignPoster";
import { RecentlyViewed } from "@/components/compare/RecentlyViewed";
import { Icon } from "@/components/Icon";
import { ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { ShelfArrows } from "@/components/ShelfArrows";
import { activeCampaign, availability, campaignIn, currentPrice, dealShowsIn, discountPct, productHref, sortProducts } from "@/lib/catalog";
import { getLiveCampaigns, getMenu, getProducts } from "@/lib/erp/client";
import { splitListingId } from "@/lib/erp/from-erp";
import type { Product } from "@/lib/erp/types";
import { formatDate, formatKes, formatTimeLeft } from "@/lib/format";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { departmentHref } from "@/lib/nav";
import { CURRENT_PHASE } from "@/lib/site";
import { isStandin } from "@/lib/standin";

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

const WAYS = [
  { key: "lipa", icon: "piggy-bank", href: "/lipa-pole-pole", phase: 3 },
  { key: "trade", icon: "recycle", href: "/trade-in", phase: 3 },
  { key: "business", icon: "building", href: "/business", phase: 1 },
  { key: "services", icon: "headset", href: "/services", phase: 1 },
] as const;

export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang } = await pageLang(params);
  return pageMeta(lang, "/");
}

/** Products with their own photo first: they sell the page better than an illustration. */
const hasPhoto = (p: Product) => Boolean(p.images[0] && !isStandin(p.images[0]));
const byPhoto = (a: Product, b: Product) => Number(hasPhoto(b)) - Number(hasPhoto(a));

function SectionHead({ id, eyebrow, title, href, linkLabel, arrows }: { id: string; eyebrow: string; title: string; href?: string; linkLabel?: string; arrows?: string }) {
  return (
    <div className="section-head">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="t-h2" id={id}>
          {title}
        </h2>
      </div>
      {href || arrows ? (
        <span className="section-actions">
          {href ? (
            <Link href={href} className="text-link">
              {linkLabel} <Icon name="arrow-right" />
            </Link>
          ) : null}
          {arrows ? <ShelfArrows target={arrows} prevIcon={<Icon name="chevron-left" />} nextIcon={<Icon name="chevron-right" />} /> : null}
        </span>
      ) : null}
    </div>
  );
}

function Shelf({ eyebrow, title, href, linkLabel, products, now }: { eyebrow: string; title: string; href: string; linkLabel: string; products: Product[]; now: number }) {
  if (!products.length) return null;
  const id = href.replace(/[^a-z0-9]+/gi, "-");
  return (
    <section className="section container" aria-labelledby={`shelf-${id}`}>
      <SectionHead id={`shelf-${id}`} eyebrow={eyebrow} title={title} href={href} linkLabel={linkLabel} arrows={`shelf-list-${id}`} />
      <div className="shelf" id={`shelf-list-${id}`}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} now={now} />
        ))}
      </div>
    </section>
  );
}

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang, t: dict } = await pageLang(params);
  const t = dict.home;
  const now = Date.now();
  const [products, menu, campaigns] = await Promise.all([getProducts(), getMenu(), getLiveCampaigns(now)]);
  const sellable = products.filter((p) => availability(p).orderable);
  const inStock = menu.departments.filter((d) => d.kind !== "services").reduce((n, d) => n + d.count, 0);

  // The live campaign the ERP placed on the home page, and its best deal (one with a poster first).
  const campaign = campaignIn(products, campaigns, "home_banner", now);
  const posters = campaigns.find((c) => c.id === campaign?.id)?.posters;
  const posterOf = (p: Product) => posters?.byProduct[splitListingId(p.id).productId];
  const bannerDeals = sortProducts(sellable.filter((p) => activeCampaign(p, now)?.campaignId === campaign?.id), "best", now);
  const heroDeal = bannerDeals.find(posterOf) ?? bannerDeals[0];
  const heroPoster = heroDeal && posterOf(heroDeal);
  const deal = heroDeal && activeCampaign(heroDeal, now);

  const allDeals = sortProducts(sellable.filter((p) => dealShowsIn(p, campaigns, "deals_row", now)), "best", now);
  const renewed = sellable
    .filter((p) => p.mode === "deed_renewed")
    .sort((a, b) => (b.unit?.passport.testedAt ?? "").localeCompare(a.unit?.passport.testedAt ?? ""));
  const newInStock = sortProducts(sellable.filter((p) => p.mode === "new_stocked"), "best", now).sort(byPhoto).slice(0, 8);
  const spotlight = [...renewed.slice(0, 2), ...newInStock].sort(byPhoto).slice(0, 3);

  // Each product once on the home page: the hero deal stays out of the shelves, and each shelf
  // skips what an earlier one showed. A shelf with fewer than three left is dropped.
  const shown = new Set<string>(heroDeal && deal && campaign ? [heroDeal.id] : spotlight.map((p) => p.id));
  const take = (list: Product[], n = 8) => {
    const out = list.filter((p) => !shown.has(p.id)).slice(0, n);
    out.forEach((p) => shown.add(p.id));
    return out.length >= 3 ? out : [];
  };
  const deals = take(allDeals);
  const newShelf = take(newInStock);
  const renewedShelf = take(renewed);
  const freshUnit = renewed[0];

  // One photo per department for its tile: the best-selling stocked product with a real photo.
  const tilePhoto = new Map<string, Product>();
  for (const p of sortProducts(sellable, "best", now)) if (hasPhoto(p) && !tilePhoto.has(p.departmentSlug)) tilePhoto.set(p.departmentSlug, p);

  return (
    <>
      {/* ------------------------------------------------ welcome: what Deed is, and the way in */}
      <section className="home-hero container" aria-labelledby="home-title">
        <div className="home-hero-copy">
          {inStock > 0 ? (
            <p className="home-kicker">
              <span className="live-dot" aria-hidden="true" />
              {t.heroKicker(inStock.toLocaleString("en-KE"))}
            </p>
          ) : null}
          <h1 className="home-title" id="home-title">
            {t.heroTitle}
          </h1>
          <p className="home-lead">{t.heroLead}</p>
          <div className="action-row">
            <Link href="/c/laptops" className="btn btn-primary btn-lg">
              {t.heroShop}
            </Link>
            <Link href={allDeals.length ? "/deals" : "#departments"} className="text-link">
              {allDeals.length ? t.heroDeals : t.heroBrowse} <Icon name="arrow-right" />
            </Link>
          </div>
          <ul className="home-assure">
            {t.assure.map((a, i) => (
              <li key={a}>
                <Icon name={["shield-halved", "mobile-screen-button", "store"][i] ?? "check"} />
                {a}
              </li>
            ))}
          </ul>
        </div>

        <div className="home-hero-visual">
          {heroDeal && deal && campaign ? (
            <Link href={productHref(heroDeal)} className="home-deal" aria-label={`${heroDeal.name}, ${formatKes(deal.dealPrice)}`}>
              <span className="home-deal-top">
                <span className="tag">{campaign.name}</span>
                <span>
                  {dict.chrome.endsIn} {formatTimeLeft(campaign.endsAt, now, lang)}
                </span>
              </span>
              <span className="home-deal-img">
                {heroPoster ? (
                  <CampaignPoster image={heroPoster} alt={posters?.alt ?? heroDeal.name} sizes="(max-width: 900px) 90vw, 520px" className="hero-poster" priority />
                ) : (
                  <ProductImage product={heroDeal} sizes="(max-width: 900px) 90vw, 520px" priority />
                )}
              </span>
              <span className="home-deal-foot">
                <span className="home-deal-name">{heroDeal.name}</span>
                <span className="home-deal-price">
                  <strong>{formatKes(deal.dealPrice)}</strong>
                  <span className="price-was">{formatKes(deal.referencePrice)}</span>
                  <span className="badge badge-grade-a">−{discountPct(deal)}%</span>
                </span>
              </span>
            </Link>
          ) : spotlight.length ? (
            <div className="home-spot">
              <p className="home-spot-label">{t.spotlight}</p>
              {spotlight.map((p, i) => (
                <Link key={p.id} href={productHref(p)} className={i === 0 ? "home-spot-main" : "home-spot-mini"}>
                  <span className="home-spot-img">
                    <ProductImage product={p} sizes={i === 0 ? "(max-width: 900px) 90vw, 480px" : "120px"} priority={i === 0} />
                  </span>
                  <span className="home-spot-text">
                    <span className="home-spot-name">{p.name}</span>
                    <strong className="home-spot-price">{formatKes(currentPrice(p, now))}</strong>
                  </span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <nav className="container home-picks" aria-label={t.popular}>
        <div className="chips chips-scroll">
          {QUICK_PICKS.map((q) => (
            <Link key={q.key} href={q.href} className="chip">
              <Icon name={q.icon} />
              {t.quick[q.key]}
            </Link>
          ))}
        </div>
      </nav>

      {campaign && heroDeal && posters?.wide ? (
        <div className="container">
          <Link href={posters.link ?? "/deals"} className="home-poster" aria-label={`${posters.alt}: ${t.seeDeals(campaign.count)}`}>
            <CampaignPoster image={posters.wide} phone={posters.phone} alt={posters.alt} sizes="(max-width: 1280px) 100vw, 1240px" />
          </Link>
        </div>
      ) : null}

      {/* ------------------------------------------------ categories */}
      <section className="section container" aria-labelledby="departments">
        <SectionHead id="departments" eyebrow={t.deptEyebrow} title={t.deptTitle} />
        <ul className="home-cats">
          {menu.departments.map((d) => {
            const photo = tilePhoto.get(d.slug);
            return (
              <li key={d.slug}>
                <Link href={departmentHref(d.slug, d.kind)} className="home-cat">
                  <span className="home-cat-text">
                    <strong>{d.name}</strong>
                    <span className="t-small t-muted">{d.kind === "services" ? dict.chrome.requestQuote : dict.chrome.inStockCount(d.count)}</span>
                  </span>
                  <span className="home-cat-art" aria-hidden="true">
                    {photo ? <ProductImage product={photo} sizes="160px" /> : <Icon name={d.icon} />}
                  </span>
                  <span className="home-cat-go" aria-hidden="true">
                    <Icon name="arrow-right" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {deals.length ? (
        <Shelf
          eyebrow={campaign ? t.dealsEyebrow(campaign.name, formatTimeLeft(campaign.endsAt, now, lang)) : t.dealsEyebrowPlain}
          title={t.dealsTitle}
          href="/deals"
          linkLabel={t.allDeals(allDeals.length)}
          products={deals}
          now={now}
        />
      ) : null}

      {newShelf.length ? <Shelf eyebrow={t.newEyebrow} title={t.newTitle} href="/search?q=new" linkLabel={t.searchNew} products={newShelf} now={now} /> : null}

      {renewedShelf.length ? <Shelf eyebrow={t.renewedEyebrow} title={t.renewedTitle} href="/renewed" linkLabel={t.allRenewed} products={renewedShelf} now={now} /> : null}

      <div className="container">
        <RecentlyViewed title={t.pickUp} limit={4} />
      </div>

      {/* ------------------------------------------------ easier ways to buy */}
      <section className="section container" aria-labelledby="ways">
        <SectionHead id="ways" eyebrow={t.waysEyebrow} title={t.waysTitle} />
        <ul className="home-ways">
          {WAYS.filter((w) => CURRENT_PHASE >= w.phase).map((w) => (
            <li key={w.key}>
              <Link href={w.href} className={`home-way home-way-${w.key}`}>
                <span className="home-way-icon" aria-hidden="true">
                  <Icon name={w.icon} />
                </span>
                <strong>{t.ways[w.key].title}</strong>
                <span className="home-way-text">{t.ways[w.key].text}</span>
                <span className="text-link">
                  {t.ways[w.key].cta} <Icon name="arrow-right" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------------------------ the unit passport, with a real one */}
      {freshUnit?.unit ? (
        <section className="section container" aria-labelledby="passport">
          <div className="home-passport">
            <div>
              <p className="eyebrow">{t.passport}</p>
              <h2 className="t-h2" id="passport">
                {t.bannerTitle}
              </h2>
              <p className="home-passport-text">{t.bannerText}</p>
              <div className="action-row">
                <Link href={productHref(freshUnit)} className="btn btn-primary">
                  {t.seeLaptop}
                </Link>
                <Link href="/help/grades" className="text-link on-dark">
                  {t.howWeGrade} <Icon name="arrow-right" />
                </Link>
              </div>
            </div>
            <div className="home-passport-card">
              <p className="t-small t-muted">{t.testedEyebrow(formatDate(freshUnit.unit.passport.testedAt, lang), freshUnit.unit.passport.serialMasked)}</p>
              <p className="t-h3">{freshUnit.name.split(" — ")[0]}</p>
              <dl>
                <div>
                  <dt>{t.grade}</dt>
                  <dd>{freshUnit.unit.passport.grade}</dd>
                </div>
                <div>
                  <dt>{t.battery}</dt>
                  <dd>{t.health(freshUnit.unit.passport.batteryHealthPct)}</dd>
                </div>
                <div>
                  <dt>{t.ssd}</dt>
                  <dd>{t.health(freshUnit.unit.passport.storageHealthPct)}</dd>
                </div>
                <div>
                  <dt>{t.checks}</dt>
                  <dd>{t.passed(freshUnit.unit.passport.checks.filter((c) => c.passed).length, freshUnit.unit.passport.checks.length)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
