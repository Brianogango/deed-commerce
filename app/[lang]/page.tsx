import Link from "next/link";

import { CampaignPoster } from "@/components/CampaignPoster";
import { HeroCarousel } from "@/components/HeroCarousel";
import { HomePhoto } from "@/components/HomePhoto";
import { RecentlyViewed } from "@/components/compare/RecentlyViewed";
import { Icon } from "@/components/Icon";
import { type CardNote, ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { ShelfArrows } from "@/components/ShelfArrows";
import { activeCampaign, availability, campaignIn, currentPrice, dealShowsIn, discountPct, productHref, sortProducts, totalStock } from "@/lib/catalog";
import { getHomeSlides, getLiveCampaigns, getMenu, getProducts, type HomeSlide, slideProduct, type StoreCampaign } from "@/lib/erp/client";
import { splitListingId } from "@/lib/erp/from-erp";
import type { Product } from "@/lib/erp/types";
import { formatDate, formatKes, formatTimeLeft } from "@/lib/format";
import { departmentPhoto, IDEA_PHOTOS, NEED_PHOTOS, PANEL_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { departmentHref } from "@/lib/nav";
import { latestPublishedReviews } from "@/lib/reviews";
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


export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang } = await pageLang(params);
  return pageMeta(lang, "/");
}

/** Products with their own photo first: they sell the page better than an illustration. */
const hasPhoto = (p: Product) => Boolean(p.images[0] && !isStandin(p.images[0]));
const byPhoto = (a: Product, b: Product) => Number(hasPhoto(b)) - Number(hasPhoto(a));

function SectionHead({ id, eyebrow, title, href, linkLabel, arrows }: { id: string; eyebrow: React.ReactNode; title: string; href?: string; linkLabel?: string; arrows?: string }) {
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
            <Link href={href} className="text-link" prefetch={false}>
              {linkLabel} <Icon name="arrow-right" />
            </Link>
          ) : null}
          {arrows ? <ShelfArrows target={arrows} prevIcon={<Icon name="chevron-left" />} nextIcon={<Icon name="chevron-right" />} /> : null}
        </span>
      ) : null}
    </div>
  );
}

function Shelf({ eyebrow, title, href, linkLabel, products, now, notes }: { eyebrow: React.ReactNode; title: string; href: string; linkLabel: string; products: Product[]; now: number; notes?: Map<string, CardNote> }) {
  if (!products.length) return null;
  const id = href.replace(/[^a-z0-9]+/gi, "-");
  return (
    <section className="section container home-shelf" aria-labelledby={`shelf-${id}`}>
      <SectionHead id={`shelf-${id}`} eyebrow={eyebrow} title={title} href={href} linkLabel={linkLabel} arrows={`shelf-list-${id}`} />
      <div className="shelf" id={`shelf-list-${id}`}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} now={now} note={notes?.get(p.id)} prefetch={false} />
        ))}
      </div>
    </section>
  );
}

/** A small product row for the compact lists (accessories, just tested). */
function MiniRow({ product, line, now }: { product: Product; line: React.ReactNode; now: number }) {
  return (
    <li>
      <Link href={productHref(product)} className="home-mini" prefetch={false}>
        <span className="home-mini-img">
          <ProductImage product={product} sizes="64px" />
        </span>
        <span className="home-mini-text">
          <span className="home-mini-name">{product.name}</span>
          <span className="home-mini-line">
            <strong>{formatKes(currentPrice(product, now))}</strong> {line}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Category tiles in one row up to six, else two even rows (8 → 4 + 4); narrower screens get up to four or three. */
function catGrid(n: number) {
  const wide = n <= 6 ? n : Math.ceil(n / 2);
  const mid = n <= 4 ? n : n % 3 === 0 ? 3 : 4;
  return { "--cat-cols": wide, "--cat-cols-mid": mid } as React.CSSProperties;
}

const TRUST_ICONS = ["screwdriver-wrench", "shield-halved", "store", "rotate-left"];

const SETUPS = [
  { key: "student", href: "/guides/best-laptop-for-students-kenya" },
  { key: "office", href: "/c/desktops-monitors" },
  { key: "cctv", href: "/c/cctv-security" },
  { key: "network", href: "/c/networking" },
] as const;

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang, t: dict } = await pageLang(params);
  const t = dict.home;
  const now = Date.now();
  const [products, menu, campaigns, erpSlides, reviews] = await Promise.all([getProducts(), getMenu(), getLiveCampaigns(now), getHomeSlides(now, lang), latestPublishedReviews(3)]);
  const sellable = products.filter((p) => availability(p).orderable);

  // The live campaign the ERP placed on the home page, and its best deal (one with a poster first).
  const campaign = campaignIn(products, campaigns, "home_banner", now);
  const posters = campaigns.find((c) => c.id === campaign?.id)?.posters;
  const posterOf = (p: Product) => posters?.byProduct[splitListingId(p.id).productId];
  // Without a live campaign there are no banner deals (an undefined id would match every product without one).
  const bannerDeals = campaign ? sortProducts(sellable.filter((p) => activeCampaign(p, now)?.campaignId === campaign.id), "best", now) : [];
  const heroDeal = bannerDeals.find(posterOf) ?? bannerDeals[0];
  const salePct = Math.max(0, ...bannerDeals.map((p) => discountPct(activeCampaign(p, now)!)));

  const renewed = sellable
    .filter((p) => p.mode === "deed_renewed")
    .sort((a, b) => (b.unit?.passport.testedAt ?? "").localeCompare(a.unit?.passport.testedAt ?? ""));
  const freshUnit = renewed[0];
  const testedThisWeek = renewed.filter((p) => now - Date.parse(p.unit!.passport.testedAt) < 7 * 86_400_000).length;

  // "Black November · ends in 2d 13h", kept current in the browser by ChromeMotion (the page is rebuilt hourly).
  const saleLeft = campaign ? (
    <>
      {campaign.name} · {dict.chrome.endsIn.toLowerCase()} <span data-ends-at={campaign.endsAt} data-lang={lang}>
        {formatTimeLeft(campaign.endsAt, now, lang)}
      </span>
    </>
  ) : null;

  // ------------------------------------------------ carousel: the ERP's slides, or four built from live data
  const defaults: HomeSlide[] = [];
  // One slide per live campaign the ERP placed on the home banner (E-commerce → Promotions), at most three:
  // its best deal on the store (one with a poster first), else its wide poster. A campaign with neither
  // has nothing a shopper can see or buy here, so it gets no slide.
  // Without the ERP's campaign list (the sample catalogue), the deal the products carry stands in.
  const bannerCampaigns: StoreCampaign[] = campaigns.length
    ? campaigns.filter((c) => c.placements.includes("home_banner")).slice(0, 3)
    : campaign
      ? [{ id: campaign.id, name: campaign.name, startsAt: "", endsAt: campaign.endsAt, placements: ["home_banner"], productIds: [], posters: { byProduct: {}, alt: campaign.name } }]
      : [];
  for (const c of bannerCampaigns) {
    const deals = sortProducts(sellable.filter((p) => activeCampaign(p, now)?.campaignId === c.id), "best", now);
    const byPoster = (p: Product) => c.posters.byProduct[splitListingId(p.id).productId];
    const hero = deals.find(byPoster) ?? deals[0];
    if (!hero && !c.posters.wide) continue;
    const maxPct = Math.max(0, ...deals.map((p) => discountPct(activeCampaign(p, now)!)));
    defaults.push({
      id: `sale-${c.id}`,
      label: c.name,
      eyebrow: `${c.name} · ${dict.chrome.endsIn.toLowerCase()} ${formatTimeLeft(c.endsAt, now, lang)}`,
      title: maxPct > 0 ? t.slideSale.title(maxPct) : c.name,
      text: t.slideSale.text(formatDate(c.endsAt, lang)),
      button: t.slideSale.button,
      link: c.posters.link ?? "/deals",
      tone: "campaign",
      productId: hero?.id,
      image: (hero && byPoster(hero)) ?? c.posters.wide,
      imageAlt: c.posters.alt,
    });
  }
  if (freshUnit) {
    defaults.push({ id: "new", label: t.slideNew.label, eyebrow: t.slideNew.eyebrow(Math.max(1, testedThisWeek)), title: t.slideNew.title, text: t.slideNew.text, button: t.slideNew.button, link: "/c/laptops", tone: "light", productId: freshUnit.id });
  }
  if (CURRENT_PHASE >= 3) {
    const saving = renewed.find((p) => p.id !== freshUnit?.id && p.id !== heroDeal?.id) ?? renewed[0];
    defaults.push({ id: "lipa", label: t.slideLipa.label, eyebrow: t.slideLipa.eyebrow, title: t.slideLipa.title, text: t.slideLipa.text, button: t.slideLipa.button, link: saving ? `/lipa-pole-pole?product=${saving.id}` : "/lipa-pole-pole", tone: "light", productId: saving?.id });
    defaults.push({ id: "trade", label: t.slideTrade.label, eyebrow: t.slideTrade.eyebrow, title: t.slideTrade.title, text: t.slideTrade.text, button: t.slideTrade.button, link: "/trade-in", tone: "light" });
  }
  const slides = erpSlides.length ? erpSlides : defaults;
  const chipFor = (s: HomeSlide, p?: Product) =>
    s.id === "lipa" ? t.slideLipa.chip : s.id === "trade" ? t.slideTrade.chip : p?.unit ? t.passChip(p.unit.passport.grade, p.unit.passport.checks.filter((c) => c.passed).length, p.unit.passport.checks.length) : undefined;
  // A campaign slide's "ends in" is kept current in the browser by ChromeMotion, like the top bar.
  const saleEyebrow = (s: HomeSlide) => {
    const c = !erpSlides.length && s.id.startsWith("sale-") ? bannerCampaigns.find((x) => `sale-${x.id}` === s.id) : undefined;
    return c ? (
      <>
        {c.name} · {dict.chrome.endsIn.toLowerCase()} <span data-ends-at={c.endsAt} data-lang={lang}>
          {formatTimeLeft(c.endsAt, now, lang)}
        </span>
      </>
    ) : undefined;
  };
  const slideNodes = slides.map((s, i) => {
    // The ERP's slides may name a product id; the slides built here name a listing that is on sale.
    const p = slideProduct(s.productId, sellable, (x) => currentPrice(x, now));
    const deal = p ? activeCampaign(p, now) : undefined;
    const chip = chipFor(s, p);
    const visualProduct = p ?? (s.id === "trade" ? renewed[renewed.length - 1] : undefined);
    return (
      <div key={s.id} className={`hc-card${s.tone === "campaign" ? " is-campaign" : ""}`}>
        <div className="hc-copy">
          {s.eyebrow ? <p className="eyebrow hc-eyebrow">{saleEyebrow(s) ?? s.eyebrow}</p> : null}
          <h2 className="hc-title">{s.title}</h2>
          {s.text ? <p className="hc-text">{s.text}</p> : null}
          <Link href={s.link} className="btn btn-primary btn-lg hc-go" prefetch={false}>
            {s.button ?? t.slideButton} <Icon name="arrow-right" />
          </Link>
        </div>
        {/* A poster the ERP described (imageAlt) is read out; otherwise the visual repeats the copy and is hidden. */}
        <div className="hc-visual" aria-hidden={s.image && s.imageAlt ? undefined : true}>
          {s.image ? (
            <CampaignPoster image={s.image} alt={s.imageAlt ?? ""} sizes="(max-width: 900px) 90vw, 560px" className="hc-poster" priority={i === 0} />
          ) : visualProduct ? (
            <span className="hc-product">
              <ProductImage product={visualProduct} sizes="(max-width: 900px) 80vw, 520px" priority={i === 0} />
            </span>
          ) : null}
          {p ? (
            <span className="hc-price">
              <span className="hc-price-name">{p.name.split(" — ")[0]}</span>
              <span className="hc-price-row">
                <strong>{formatKes(currentPrice(p, now))}</strong>
                {deal ? <span className="price-was">{formatKes(deal.referencePrice)}</span> : null}
                {deal ? <span className="deal-pill">−{discountPct(deal)}%</span> : null}
              </span>
            </span>
          ) : null}
          {chip ? (
            <span className="hc-chip">
              <span className="live-dot" />
              {chip}
            </span>
          ) : null}
        </div>
      </div>
    );
  });

  // ------------------------------------------------ each product once across the shelves
  // (the carousel rotates, so its products still appear below: the deals shelf always shows the deals)
  const shown = new Set<string>();
  const take = (list: Product[], n: number, min = 3) => {
    const out = list.filter((p) => !shown.has(p.id)).slice(0, n);
    if (out.length < min) return [];
    out.forEach((p) => shown.add(p.id));
    return out;
  };

  const allDeals = sortProducts(sellable.filter((p) => dealShowsIn(p, campaigns, "deals_row", now)), "best", now);
  const deals = take(allDeals, 8);

  // Laptops by need: a real "from" price for each, from what's in stock.
  const laptops = sellable.filter((p) => p.departmentSlug === "laptops");
  const cheapest = (list: Product[]) => [...list].sort((a, b) => currentPrice(a, now) - currentPrice(b, now))[0];
  const needs = [
    { key: "students" as const, href: "/c/laptops?max=30000", pick: cheapest(laptops.filter((p) => currentPrice(p, now) <= 30000)) },
    { key: "business" as const, href: "/guides/laptops-for-business-kenya", pick: cheapest(laptops.filter((p) => /thinkpad|elitebook|latitude|probook/i.test(p.name))) },
    { key: "performance" as const, href: "/search?q=core+i7", pick: cheapest(laptops.filter((p) => /i7|ryzen 7/i.test(p.attributes.processor ?? p.name) || /16|32/.test(p.attributes.memory ?? ""))) },
  ].filter((n): n is typeof n & { pick: Product } => Boolean(n.pick));

  // Selling fast: this week's sales from the ERP first, then the most-reviewed. Every card says why.
  const ranked = [...sellable].sort((a, b) => (b.soldLast7Days ?? 0) - (a.soldLast7Days ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0));
  const selling = take(ranked.filter((p) => (p.soldLast7Days ?? 0) >= 3 || (p.rating?.count ?? 0) >= 10), 8);
  // Until the ERP has a week of sales or enough reviews, the row still shows: what's in stock to collect today,
  // with a real photo first, laptops first, and no "selling fast" claim on it.
  const inStockNow = selling.length
    ? []
    : take(sellable.filter((p) => (p.mode === "deed_renewed" || p.mode === "new_stocked") && totalStock(p) > 0).sort((a, b) => byPhoto(a, b) || Number(b.departmentSlug === "laptops") - Number(a.departmentSlug === "laptops") || totalStock(b) - totalStock(a)), 8);
  const fast = selling.length ? selling : inStockNow;
  const notes = new Map<string, CardNote>();
  for (const p of fast) {
    const left = p.mode === "new_stocked" ? totalStock(p) : 0;
    if ((p.soldLast7Days ?? 0) >= 3) notes.set(p.id, { text: t.reasonSold(p.soldLast7Days!), tone: "info" });
    else if (left > 0 && left <= 3) notes.set(p.id, { text: t.reasonLeft(left), tone: "warning" });
    else if (p.rating) notes.set(p.id, { text: t.reasonRated(p.rating.average.toFixed(1), p.rating.count), tone: "info" });
  }

  const accessories = take(sortProducts(sellable.filter((p) => p.departmentSlug === "parts-accessories"), "best", now), 4, 1);
  // A compact list may repeat a laptop from a shelf above: it's the newest tested, in order.
  const justTested = renewed.slice(0, 4);

  // One photo per department for its tile: the best-selling stocked product with a real photo.
  const tilePhoto = new Map<string, Product>();
  for (const p of sortProducts(sellable, "best", now)) if (hasPhoto(p) && !tilePhoto.has(p.departmentSlug)) tilePhoto.set(p.departmentSlug, p);

  return (
    <>
      <h1 className="visually-hidden">{t.h1}</h1>

      {/* ------------------------------------------------ carousel (A1.2): offers, set in the ERP */}
      <div className="container home-carousel">
        <HeroCarousel
          slides={slideNodes}
          labels={slides.map((s) => s.label)}
          t={{ region: t.carousel, prev: t.prevSlide, next: t.nextSlide, slideOf: t.slideOf, pause: t.pauseSlides, play: t.playSlides }}
          icons={{ prev: <Icon name="chevron-left" />, next: <Icon name="chevron-right" />, pause: <Icon name="pause" />, play: <Icon name="play" /> }}
        />
      </div>

      <nav className="container home-picks" aria-label={t.popular}>
        <div className="chips chips-scroll">
          {QUICK_PICKS.map((q) => (
            <Link key={q.key} href={q.href} className="chip" prefetch={false}>
              <Icon name={q.icon} />
              {t.quick[q.key]}
            </Link>
          ))}
        </div>
      </nav>

      {/* ------------------------------------------------ why Deed, in one line (the footer has the detail) */}
      <section className="container home-trust" aria-label={dict.chrome.footer.whyLabel}>
        <ul>
          {dict.chrome.footer.trust.map(([title], i) => (
            <li key={title}>
              <Icon name={TRUST_ICONS[i] ?? "check"} />
              {title}
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------------------------ categories: one compact row */}
      <section className="section container" aria-labelledby="departments">
        <SectionHead id="departments" eyebrow={t.deptEyebrow} title={t.deptTitle} />
        <ul className="home-cat-row" style={catGrid(menu.departments.length)}>
          {menu.departments.map((d) => {
            const scene = departmentPhoto(d.slug, d.name);
            const photo = tilePhoto.get(d.slug);
            return (
              <li key={d.slug}>
                <Link href={departmentHref(d.slug, d.kind)} className="home-cat-tile" prefetch={false}>
                  <span className={`home-cat-tile-art${scene ? " is-scene" : ""}`} aria-hidden="true">
                    {scene ? <HomePhoto photo={scene} sizes="(max-width: 900px) 160px, 300px" /> : photo ? <ProductImage product={photo} sizes="200px" /> : <Icon name={d.icon} />}
                  </span>
                  <strong>{d.name}</strong>
                  <span className="t-small t-muted">{d.kind === "services" ? dict.chrome.requestQuote : dict.chrome.inStockCount(d.count)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ------------------------------------------------ offers first */}
      <Shelf
        eyebrow={saleLeft ?? t.dealsEyebrowPlain}
        title={t.dealsTitle}
        href="/deals"
        linkLabel={t.allDeals(allDeals.length)}
        products={deals}
        now={now}
      />

      {/* ------------------------------------------------ laptops by need */}
      {needs.length ? (
        <section className="section container" aria-labelledby="needs">
          <SectionHead id="needs" eyebrow={t.needEyebrow} title={t.needTitle} href="/c/laptops" linkLabel={t.allLaptops} />
          <ul className="home-needs">
            {needs.map((n) => (
              <li key={n.key}>
                <Link href={n.href} className="home-need" prefetch={false}>
                  <span className="home-need-img">
                    <HomePhoto photo={NEED_PHOTOS[n.key]} sizes="(max-width: 900px) 80vw, 400px" />
                    {/* The laptop itself, only when the ERP has its photo: an illustration on a photo looks unfinished. */}
                    {hasPhoto(n.pick) ? (
                      <span className="home-need-pick" aria-hidden="true">
                        <ProductImage product={n.pick} sizes="96px" />
                      </span>
                    ) : null}
                  </span>
                  <span className="home-need-text">
                    <strong>{t.needs[n.key].title}</strong>
                    <span>{t.needs[n.key].line}</span>
                    <span className="home-need-from">
                      {t.fromPrice} <strong>{formatKes(currentPrice(n.pick, now))}</strong>
                      <span className="home-need-go" aria-hidden="true">
                        <Icon name="arrow-right" />
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ------------------------------------------------ the photo panel: the live sale, or else trade-in / new laptops */}
      {(() => {
        const sale = campaign && bannerDeals.length ? campaign : undefined;
        // Without a live sale the panel keeps its place with an offer that always holds (never a made-up discount).
        const panel = sale
          ? { eyebrow: saleLeft, title: salePct > 0 ? t.slideSale.title(salePct) : sale.name, text: t.slideSale.text(formatDate(sale.endsAt, lang)), button: t.slideSale.button, href: "/deals" }
          : CURRENT_PHASE >= 3
            ? { eyebrow: t.slideTrade.eyebrow, title: t.slideTrade.title, text: t.slideTrade.text, button: t.slideTrade.button, href: "/trade-in" }
            : { eyebrow: t.slideNew.label, title: t.slideNew.title, text: t.slideNew.text, button: t.slideNew.button, href: "/c/laptops" };
        return (
          <section className="section container" aria-labelledby="sale-panel">
            <Link href={panel.href} className="home-sale" prefetch={false}>
              <span className="home-sale-copy">
                <span className="eyebrow">{panel.eyebrow}</span>
                <strong className="home-sale-title" id="sale-panel">
                  {panel.title}
                </strong>
                <span className="home-sale-text">{panel.text}</span>
                <span className="btn btn-light home-sale-go">
                  {panel.button} <Icon name="arrow-right" />
                </span>
              </span>
              <span className="home-sale-art" aria-hidden="true">
                <HomePhoto photo={PANEL_PHOTOS.deals} sizes="(max-width: 900px) 100vw, 640px" />
                {sale && salePct > 0 ? (
                  <span className="home-sale-badge">
                    <small>{t.salePanelUpTo}</small>
                    {salePct}%
                  </span>
                ) : null}
              </span>
            </Link>
          </section>
        );
      })()}

      {/* ------------------------------------------------ what's selling, and why */}
      {selling.length ? (
        <Shelf eyebrow={t.fastEyebrow} title={t.fastTitle} href="/c/laptops?sort=best" linkLabel={t.fastAll} products={fast} now={now} notes={notes} />
      ) : (
        <Shelf eyebrow={t.spotlight} title={t.inStockTitle} href="/c/laptops?today=1" linkLabel={t.allLaptops} products={fast} now={now} />
      )}

      <div className="container">
        <RecentlyViewed title={t.pickUp} limit={4} />
      </div>

      {/* ------------------------------------------------ accessories · just tested · business */}
      <section className={`section container home-trio cols-${1 + Number(accessories.length > 0) + Number(justTested.length > 0)}`}>
        {accessories.length ? (
          <div>
            <SectionHead id="setup" eyebrow={t.accessoriesEyebrow} title={t.setupTitle} href="/c/parts-accessories" linkLabel={t.seeAll} />
            <ul className="home-mini-list">
              {accessories.map((p) => (
                <MiniRow key={p.id} product={p} line={null} now={now} />
              ))}
            </ul>
          </div>
        ) : null}
        {justTested.length ? (
          <div className="home-trio-mid">
            <SectionHead id="tested" eyebrow={t.renewedEyebrow} title={t.testedTitle} href="/renewed" linkLabel={t.seeAll} />
            <ul className="home-mini-list">
              {justTested.map((p) => (
                <MiniRow key={p.id} product={p} now={now} line={<span className="t-muted">{t.testedLine(p.unit!.passport.grade, formatDate(p.unit!.passport.testedAt, lang))}</span>} />
              ))}
            </ul>
          </div>
        ) : null}
        <Link href="/business" className="home-biz" prefetch={false}>
          <HomePhoto photo={PANEL_PHOTOS.business} sizes="(max-width: 1100px) 100vw, 420px" className="home-biz-photo" />
          <span className="eyebrow">{t.bizEyebrow}</span>
          <strong className="home-biz-title">{t.bizTitle}</strong>
          <span className="home-biz-text">{t.bizText}</span>
          <span className="btn btn-light home-biz-go">{t.bizCta}</span>
        </Link>
      </section>

      {/* ------------------------------------------------ workspace ideas: a photo for each setup */}
      <section className="section container" aria-labelledby="setups">
        <SectionHead id="setups" eyebrow={t.setupsEyebrow} title={t.setupsTitle} href="/guides" linkLabel={t.guides} />
        <ul className="home-setups">
          {SETUPS.map((x) => (
            <li key={x.key}>
              <Link href={x.href} className="home-setup" prefetch={false}>
                <span className="home-setup-art" aria-hidden="true">
                  <HomePhoto photo={IDEA_PHOTOS[x.key]} sizes="(max-width: 900px) 90vw, 300px" />
                </span>
                <span className="home-setup-text">
                  <strong>{t.setups[x.key].title}</strong>
                  <span>{t.setups[x.key].line}</span>
                </span>
                <span className="home-setup-go" aria-hidden="true">
                  <Icon name="arrow-right" />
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
                <Link href={productHref(freshUnit)} className="btn btn-primary" prefetch={false}>
                  {t.seeLaptop}
                </Link>
                <Link href="/help/grades" className="text-link on-dark" prefetch={false}>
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

      {/* ------------------------------------------------ verified reviews only */}
      {reviews.length ? (
        <section className="section container" aria-labelledby="reviews">
          <div className="section-head">
            <div>
              <h2 className="t-h2" id="reviews">
                {t.reviewsTitle}
              </h2>
            </div>
            <span className="t-small t-muted">{t.reviewsNote}</span>
          </div>
          <ul className="home-reviews">
            {reviews.map((r) => (
              <li key={r.id}>
                <figure className="home-review">
                  <span className="stars" role="img" aria-label={`${r.rating} / 5`}>
                    {"★".repeat(r.rating)}
                  </span>
                  <blockquote>
                    <strong>{r.title}</strong> {r.body}
                  </blockquote>
                  <figcaption>
                    {r.displayName} · {t.bought(r.productName)}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
