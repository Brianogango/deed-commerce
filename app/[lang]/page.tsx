import Link from "next/link";
import { Fragment } from "react";

import { CampaignPoster } from "@/components/CampaignPoster";
import { RecentlyViewed } from "@/components/compare/RecentlyViewed";
import { HeroCarousel } from "@/components/HeroCarousel";
import { HomePhoto } from "@/components/HomePhoto";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { type CardNote, ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { TrendingRotator } from "@/components/TrendingRotator";
import { ShelfArrows } from "@/components/ShelfArrows";
import { activeCampaign, availability, campaignIn, modelName, currentPrice, dealShowsIn, discountPct, modelKey, oneCardPerModel, productHref, sortProducts, totalStock } from "@/lib/catalog";
import { getDeliveryRates, getHomeSlides, getLiveCampaigns, getLocations, getMenu, getProducts, type HomeSlide, slideProduct, type StoreCampaign } from "@/lib/erp/client";
import { splitListingId } from "@/lib/erp/from-erp";
import type { MenuDepartment, Product } from "@/lib/erp/types";
import { formatDate, formatKes, formatTimeLeft } from "@/lib/format";
import { homeLines, type HomeLine } from "@/lib/home-lines";
import { departmentKey, IDEA_PHOTOS, NEED_PHOTOS, PANEL_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { departmentHref } from "@/lib/nav";
import { CURRENT_PHASE } from "@/lib/site";
import { isStandin } from "@/lib/standin";
import { faqLd, storesLd } from "@/lib/structured-data";
import { deliverySummary, homeFaqs } from "@/lib/home-faq";
import { texts } from "@/lib/i18n/texts";

// Pre-built on the CDN; ERP webhooks refresh it within seconds of a change.
export const revalidate = 3600;

/** Products on each "Shop by category" row. */
const ROW_SIZE = 12;


export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang, t } = await pageLang(params);
  // The home title already names the shop, so it skips the "· Deed Technologies" template.
  return { title: { absolute: t.meta.title }, ...pageMeta(lang, "/") };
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

/** A titled row of product cards. It moves only when the shopper swipes or uses the arrows. */
function Shelf({ eyebrow, title, href, linkLabel, products, now, notes, sid }: { eyebrow: React.ReactNode; title: string; href: string; linkLabel: string; products: Product[]; now: number; notes?: Map<string, CardNote>; sid?: string }) {
  if (!products.length) return null;
  const id = sid ?? href.replace(/[^a-z0-9]+/gi, "-");
  return (
    <section className="section container home-shelf" aria-labelledby={`shelf-${id}`}>
      <SectionHead id={`shelf-${id}`} eyebrow={eyebrow} title={title} href={href} linkLabel={linkLabel} arrows={`shelf-list-${id}`} />
      <div id={`shelf-list-${id}`} className="shelf">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} now={now} note={notes?.get(p.id)} prefetch={false} />
        ))}
      </div>
    </section>
  );
}

/** The icon beside each line's name in "Shop by category". */
const LINE_ICONS: Record<string, string> = {
  power: "battery-full",
  monitors: "desktop",
  desktops: "microchip",
  laptops: "laptop",
  accessories: "headphones",
  storage: "memory",
  printers: "print",
  networking: "network-wired",
  cctv: "video",
  parts: "screwdriver-wrench",
  software: "compact-disc",
};

/**
 * One line in "Shop by category": an icon tile, the line's name and how many products it has, "See all",
 * then a row of the store's product cards that moves by itself, with arrows on either side.
 */
function CategoryRow({ line, name, icon, featured, now, half, t }: { line: HomeLine; name: string; icon: string; featured: boolean; now: number; half?: boolean; t: { count: (n: number) => string; seeAll: string; featured: string } }) {
  const id = `cat-${line.key.replace(/[^a-z0-9]+/gi, "-")}`;
  return (
    <section className="hm-catrow" aria-labelledby={id}>
      <div className="hm-catrow-head">
        <span className="hm-catrow-icon" aria-hidden="true">
          <Icon name={icon} />
        </span>
        <div className="hm-catrow-name">
          <h3 id={id}>
            {name}
            {featured ? <span className="hm-catrow-badge">{t.featured}</span> : null}
          </h3>
          <p>{t.count(line.products.length)}</p>
        </div>
        <Link href={line.href} className="text-link hm-catrow-all" prefetch={false}>
          {t.seeAll.replace("{name}", name.toLowerCase())} <Icon name="arrow-right" />
        </Link>
      </div>
      <div className="hm-catrow-body">
        <div id={`${id}-list`} className={`shelf hm-catrow-shelf${half ? " is-half" : ""}`}>
          {[...line.products].sort(byPhoto).slice(0, ROW_SIZE).map((p) => (
            <ProductCard key={p.id} product={p} now={now} prefetch={false} />
          ))}
        </div>
        {line.products.length > (half ? 2 : 4) ? <ShelfArrows target={`${id}-list`} prevIcon={<Icon name="arrow-left" />} nextIcon={<Icon name="arrow-right" />} /> : null}
      </div>
    </section>
  );
}

/** Deed's warranty on renewed laptops, as the "Why buy from Deed" strip promises. */
const RENEWED_WARRANTY_MONTHS = 6;

const FAQ_TEXT = texts({
  en: { eyebrow: "Before you buy", title: "Questions people ask", more: "More in the help centre", go: "Read more" },
  sw: { eyebrow: "Kabla ya kununua", title: "Maswali wanayouliza watu", more: "Zaidi kwenye kituo cha msaada", go: "Soma zaidi" },
});

const TRUST_ICONS = ["screwdriver-wrench", "shield-halved", "store", "rotate-left"];

/**
 * "Ideas for your setup". Each goes to the ERP's department for it when the menu has one (found by
 * slug or name, as the department photos are), else to a page that always exists: a guide or a search.
 */
const SETUPS = [
  { key: "student", dept: undefined, fallback: "/guides/best-laptop-for-students-kenya" },
  { key: "office", dept: "desktops-monitors", fallback: "/search?q=desktop" },
  { key: "cctv", dept: "cctv-security", fallback: "/guides/cctv-installation-cost-nairobi" },
  { key: "network", dept: "networking", fallback: "/search?q=router" },
] as const;

function setupHref(x: (typeof SETUPS)[number], departments: MenuDepartment[]): string {
  if (!x.dept) return x.fallback;
  const d = departments.find((d) => d.kind === "products" && d.count > 0 && departmentKey(d.slug, d.name) === x.dept);
  return d ? departmentHref(d.slug, d.kind) : x.fallback;
}

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang, t: dict } = await pageLang(params);
  const t = dict.home;
  const now = Date.now();
  const [products, menu, campaigns, erpSlides, locations, rates] = await Promise.all([
    getProducts(),
    getMenu(),
    getLiveCampaigns(now),
    getHomeSlides(now, lang),
    getLocations().catch(() => []),
    getDeliveryRates().catch(() => []),
  ]);
  const faqs = homeFaqs(lang, deliverySummary(rates), Number(process.env.DELIVERY_FEE_NAIROBI ?? 350), RENEWED_WARRANTY_MONTHS).filter((f) => CURRENT_PHASE >= 3 || f.href !== "/trade-in");
  const sellable = products.filter((p) => availability(p).orderable);

  // The live campaign the ERP placed on the home page, and its best deal (one with a poster first).
  const campaign = campaignIn(products, campaigns, "home_banner", now);
  const posters = campaigns.find((c) => c.id === campaign?.id)?.posters;
  const posterOf = (p: Product) => posters?.byProduct[splitListingId(p.id).productId];
  // Without a live campaign there are no banner deals (an undefined id would match every product without one).
  const bannerDeals = campaign ? sortProducts(sellable.filter((p) => activeCampaign(p, now)?.campaignId === campaign.id), "best", now) : [];
  const heroDeal = bannerDeals.find(posterOf) ?? bannerDeals.find(hasPhoto) ?? bannerDeals[0];
  const salePct = Math.max(0, ...bannerDeals.map((p) => discountPct(activeCampaign(p, now)!)));

  const renewed = sellable
    .filter((p) => p.mode === "deed_renewed")
    .sort((a, b) => (b.unit?.passport.testedAt ?? "").localeCompare(a.unit?.passport.testedAt ?? ""));
  // The banner and the passport show a laptop with its own photo when one has it: a drawing under
  // "tested and shown" undoes the promise.
  const freshUnit = renewed.find(hasPhoto) ?? renewed[0];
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
    const hero = deals.find(byPoster) ?? deals.find(hasPhoto) ?? deals[0];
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
    // Another model than the other slides show, so the carousel doesn't repeat a machine.
    const others = renewed.filter((p) => ![freshUnit, heroDeal].some((x) => x && modelKey(x) === modelKey(p)));
    const saving = others.find(hasPhoto) ?? others[0] ?? renewed[0];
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
    const visualProduct = p ?? (s.id === "trade" ? ([...renewed].reverse().find(hasPhoto) ?? renewed[renewed.length - 1]) : undefined);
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
              <span className="hc-price-name">{modelName(p.name)}</span>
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
  // A renewed model counts once: its units share one card (oneCardPerModel).
  const shown = new Set<string>();
  const take = (list: Product[], n: number, min = 3) => {
    // Products with their own photo first (a stable sort, so the order within each half holds).
    const out = [...oneCardPerModel(list, now)].sort(byPhoto).filter((p) => !shown.has(modelKey(p))).slice(0, n);
    if (out.length < min) return [];
    out.forEach((p) => shown.add(modelKey(p)));
    return out;
  };

  const allDeals = sortProducts(sellable.filter((p) => dealShowsIn(p, campaigns, "deals_row", now)), "best", now);
  const deals = take(allDeals, 8);
  // No deals in the ERP today: the row keeps its place with the newest Deed-tested laptops (their real prices).
  const freshRenewed = deals.length ? [] : take(renewed, 8);
  const freshLaptops = deals.length || freshRenewed.length ? [] : take(sortProducts(sellable.filter((p) => p.departmentSlug === "laptops"), "best", now), 8);

  // Laptops by need: a real "from" price for each, from what's in stock.
  const laptops = sellable.filter((p) => p.departmentSlug === "laptops");
  const cheapest = (list: Product[]) => [...list].sort((a, b) => currentPrice(a, now) - currentPrice(b, now))[0];
  const needs = [
    { key: "students" as const, href: "/c/laptops?max=30000", pick: cheapest(laptops.filter((p) => currentPrice(p, now) <= 30000)) },
    { key: "business" as const, href: "/guides/laptops-for-business-kenya", pick: cheapest(laptops.filter((p) => /thinkpad|elitebook|latitude|probook/i.test(p.name))) },
    { key: "performance" as const, href: "/search?q=core+i7", pick: cheapest(laptops.filter((p) => /i7|ryzen 7/i.test(p.attributes.processor ?? p.name) || /16|32/.test(p.attributes.memory ?? ""))) },
  ].filter((n): n is typeof n & { pick: Product } => Boolean(n.pick));

  // Trending now (was "What Nairobi is buying"): the ERP's laptops, ranked by this week's sales (soldLast7Days), then verified
  // reviews, then those with their own photo and the most in stock. A card says why only from real data.
  const isLaptop = (p: Product) => p.departmentSlug === "laptops" || /laptop|notebook/i.test(p.departmentSlug);
  const ranked = [...sellable].sort(
    (a, b) =>
      (b.soldLast7Days ?? 0) - (a.soldLast7Days ?? 0) ||
      (b.rating?.count ?? 0) - (a.rating?.count ?? 0) ||
      byPhoto(a, b) ||
      totalStock(b) - totalStock(a),
  );
  // The best of everything, not only laptops; at most three laptops, so toner, routers and cameras get seen too.
  let laptopsInFast = 0;
  const fast = take(
    // Grouped first, so three units of one model don't use up the three laptop places.
    oneCardPerModel(ranked, now).filter((p) => !isLaptop(p) || laptopsInFast++ < 3),
    12,
  );
  // "Trending now" turns through sets of four: only whole sets, so the grid never shows a gap.
  // Cards left over are handed back, so the rows below can still show them.
  if (fast.length > 4) fast.splice(fast.length - (fast.length % 4)).forEach((p) => shown.delete(modelKey(p)));
  const notes = new Map<string, CardNote>();
  for (const p of fast) {
    if ((p.soldLast7Days ?? 0) >= 1) notes.set(p.id, { text: t.reasonSold(p.soldLast7Days!), tone: "info" });
    else if (p.rating) notes.set(p.id, { text: t.reasonRated(p.rating.average.toFixed(1), p.rating.count), tone: "info" });
  }


  // ------------------------------------------------ shop by category: a row for every line the store carries (lib/home-lines.ts)
  // Power backup, monitors, desktops, laptops and accessories first, then the rest. Products may also be in
  // the deals row above: this is the whole store at a glance, so no line is left short.
  const lines = homeLines(sellable, menu.departments, now);
  // The line with the most on sale today is "Featured".
  const dealsIn = (l: HomeLine) => l.products.filter((p) => activeCampaign(p, now)).length;
  const featuredLine = [...lines].sort((a, b) => dealsIn(b) - dealsIn(a))[0];

  // Popular searches: laptops under 30k, then the busiest category of every product department.
  const picks = [
    { key: "under30", label: t.quick.under30, icon: "laptop", href: "/c/laptops?max=30000" },
    ...menu.departments
      .filter((d) => d.kind === "products")
      .flatMap((d) => {
        const c = [...d.categories].filter((x) => x.count > 0).sort((a, b) => b.count - a.count)[0];
        return c ? [{ key: `${d.slug}-${c.slug}`, label: c.name, icon: d.icon, href: `${departmentHref(d.slug, d.kind)}?category=${encodeURIComponent(c.slug)}` }] : [];
      }),
    { key: "today", label: t.quick.today, icon: "store", href: "/c/laptops?today=1" },
  ];
  // ------------------------------------------------ laptops by need, and the photo panel
  const needsNode = needs.length ? (
    <section className="section container" aria-labelledby="needs">
      <SectionHead id="needs" eyebrow={t.needEyebrow} title={t.needTitle} href="/c/laptops" linkLabel={t.allLaptops} />
      <ul className="home-needs">
        {needs.map((n) => (
          <li key={n.key}>
            <Link href={n.href} className="home-need" prefetch={false}>
              <span className="home-need-img">
                <HomePhoto photo={NEED_PHOTOS[n.key]} sizes="(max-width: 900px) 80vw, 400px" />
                <span className="home-need-pick" aria-hidden="true">
                  <ProductImage product={n.pick} sizes="96px" />
                </span>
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
  ) : null;
  const salePanel = (() => {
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
  })();

  // ------------------------------------------------ shop by category, spread down the page
  // Two lines with only a card or two share one row (half each), so no row is mostly empty. The rows come
  // in groups of two, and a photo section sits between groups (laptops by need right after the laptops),
  // so the page alternates pictures and products instead of piling the pictures at the bottom.
  const blocks: HomeLine[][] = [];
  for (const l of lines) {
    const prev = blocks[blocks.length - 1];
    const small = l.products.length <= 2;
    if (small && prev?.length === 1 && prev[0]!.products.length <= 2) prev.push(l);
    else blocks.push([l]);
  }
  const catChunks: HomeLine[][][] = [];
  for (let i = 0; i < blocks.length; i += 2) catChunks.push(blocks.slice(i, i + 2));
  const bizNode = (
    <section className="section container home-trio cols-1">
      <Link href="/business" className="home-biz" prefetch={false}>
        <HomePhoto photo={PANEL_PHOTOS.business} sizes="100vw" className="home-biz-photo" />
        <span className="eyebrow">{t.bizEyebrow}</span>
        <strong className="home-biz-title">{t.bizTitle}</strong>
        <span className="home-biz-text">{t.bizText}</span>
        <span className="btn btn-light home-biz-go">{t.bizCta}</span>
      </Link>
    </section>
  );
  const setupsNode = (
    <section className="section container" aria-labelledby="setups">
      <SectionHead id="setups" eyebrow={t.setupsEyebrow} title={t.setupsTitle} href="/guides" linkLabel={t.guides} />
      <ul className="home-setups">
        {SETUPS.map((x) => (
          <li key={x.key}>
            <Link href={setupHref(x, menu.departments)} className="home-setup" prefetch={false}>
              <span className="home-setup-art" aria-hidden="true">
                <HomePhoto photo={IDEA_PHOTOS[x.key]} sizes="(max-width: 900px) 45vw, 300px" />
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
  );
  const laptopsChunk = catChunks.findIndex((c) => c.some((b) => b.some((l) => l.key === "laptops")));
  const breakList: React.ReactNode[] = [salePanel, setupsNode, bizNode];
  const breaks: React.ReactNode[] = [];
  for (let ci = 0; ci < Math.max(catChunks.length, 1); ci++) breaks.push(ci === laptopsChunk || (laptopsChunk < 0 && ci === 0) ? needsNode : breakList.shift());
  breaks.push(...breakList);

  return (
    <>
      <h1 className="visually-hidden">{t.h1}</h1>
      {storesLd(locations).length ? <JsonLd data={storesLd(locations)} /> : null}

      {/* ------------------------------------------------ carousel (A1.2): offers, set in the ERP */}
      <div className="container home-carousel">
        <HeroCarousel
          slides={slideNodes}
          labels={slides.map((s) => s.label)}
          t={{ region: t.carousel, prev: t.prevSlide, next: t.nextSlide, slideOf: t.slideOf, pause: t.pauseSlides, play: t.playSlides }}
          icons={{ prev: <Icon name="chevron-left" />, next: <Icon name="chevron-right" />, pause: <Icon name="pause" />, play: <Icon name="play" /> }}
        />
      </div>

      {/* ------------------------------------------------ popular searches and why Deed, as one band under the offers */}
      <div className="container hm-strip">
        <nav className="hm-picks" aria-label={t.popular}>
          <p className="hm-picks-title">{t.popular}</p>
          <ul className="hm-picks-list">
            {picks.map((q) => (
              <li key={q.key}>
                <Link href={q.href} className="hm-pick" prefetch={false}>
                  <span className="hm-pick-icon" aria-hidden="true">
                    <Icon name={q.icon} />
                  </span>
                  <span className="hm-pick-label">{q.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <section className="hm-trust" aria-label={dict.chrome.footer.whyLabel}>
          <ul tabIndex={0}>
            {dict.chrome.footer.trust.map(([title, text], i) => (
              <li key={title}>
                <span className="hm-trust-icon" aria-hidden="true">
                  <Icon name={TRUST_ICONS[i] ?? "check"} />
                </span>
                <span className="hm-trust-text">
                  <strong>{title}</strong>
                  <span>{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* ------------------------------------------------ for a returning shopper: what they looked at last time (kept in their browser) */}
      <div className="container hm-recent">
        <RecentlyViewed title={t.pickUp} />
      </div>

      {/* ------------------------------------------------ offers first */}
      {deals.length ? (
        <Shelf eyebrow={saleLeft ?? t.dealsEyebrowPlain} title={t.dealsTitle} href="/deals" linkLabel={t.allDeals(oneCardPerModel(allDeals, now).length)} products={deals} now={now} />
      ) : (
        <Shelf
          eyebrow={freshRenewed.length ? t.renewedEyebrow : t.spotlight}
          title={freshRenewed.length ? t.renewedTitle : t.slideNew.title}
          href={freshRenewed.length ? "/renewed" : "/c/laptops"}
          linkLabel={freshRenewed.length ? t.allRenewed : t.allLaptops}
          products={freshRenewed.length ? freshRenewed : freshLaptops}
          now={now}
        />
      )}

      {/* ------------------------------------------------ shop by category: every line, a moving row each, with photo sections in between */}
      {catChunks.map((chunk, ci) => (
        <Fragment key={ci}>
          <div className="hm-cats-band">
            <section className="section container hm-cats" {...(ci === 0 ? { "aria-labelledby": "shop-by-category" } : { "aria-label": t.catsTitle })}>
              {ci === 0 ? (
                <div className="section-head">
                  <div>
                    <h2 className="t-h2" id="shop-by-category">
                      {t.catsTitle}
                    </h2>
                    <p className="hm-cats-sub">{t.catsSub}</p>
                  </div>
                  <span className="section-actions">
                    <Link href="/search" className="text-link" prefetch={false}>
                      {t.catsViewAll} <Icon name="arrow-right" />
                    </Link>
                  </span>
                </div>
              ) : null}
              {chunk.map((block) => (
                <div key={block.map((l) => l.key).join("+")} className={`hm-catblock${block.length > 1 ? " is-pair" : ""}`}>
                  {block.map((l) => (
                    <CategoryRow
                      key={l.key}
                      line={l}
                      name={l.name ?? t.lines[l.key] ?? l.key}
                      icon={LINE_ICONS[l.key] ?? menu.departments.find((d) => d.slug === l.departmentSlug)?.icon ?? "box-open"}
                      featured={l === featuredLine && dealsIn(l) > 0}
                      now={now}
                      half={block.length > 1}
                      t={{ count: t.catsCount, seeAll: t.catsSeeAll, featured: t.catsFeatured }}
                    />
                  ))}
                </div>
              ))}
            </section>
          </div>
          {breaks[ci] ?? null}
        </Fragment>
      ))}
      {breaks.slice(catChunks.length).map((b, i) => (
        <Fragment key={i}>{b}</Fragment>
      ))}

      {/* ------------------------------------------------ what's selling, and why (every department) */}
      {fast.length ? (
        <section className="section container home-shelf home-trending" aria-labelledby="shelf-fast">
          <SectionHead id="shelf-fast" eyebrow={t.fastEyebrow} title={t.fastTitle} href="/deals" linkLabel={t.fastAll} />
          <TrendingRotator
            labelledBy="shelf-fast"
            pages={Array.from({ length: Math.ceil(fast.length / 4) }, (_, i) =>
              fast.slice(i * 4, i * 4 + 4).map((p) => <ProductCard key={p.id} product={p} now={now} note={notes.get(p.id)} prefetch={false} />),
            )}
          />
        </section>
      ) : null}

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
              <p className="t-h3">{modelName(freshUnit.name)}</p>
              <dl>
                <div>
                  <dt>{t.grade}</dt>
                  <dd>{freshUnit.unit.passport.grade}</dd>
                </div>
                <div>
                  <dt>{t.battery}</dt>
                  <dd>{t.health(freshUnit.unit.passport.batteryHealthPct)}</dd>
                </div>
                {freshUnit.unit.passport.storageHealthPct != null ? (
                  <div>
                    <dt>{t.ssd}</dt>
                    <dd>{t.health(freshUnit.unit.passport.storageHealthPct)}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>{t.checks}</dt>
                  <dd>{t.passed(freshUnit.unit.passport.checks.filter((c) => c.passed).length, freshUnit.unit.passport.checks.length)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------ the questions shoppers ask before buying, answered on the page */}
      <section className="section container home-faq" aria-labelledby="home-faq">
        <SectionHead id="home-faq" eyebrow={FAQ_TEXT[lang].eyebrow} title={FAQ_TEXT[lang].title} href="/help" linkLabel={FAQ_TEXT[lang].more} />
        <div className="home-faq-list">
          {faqs.map((f) => (
            <details key={f.q} className="faq">
              <summary>{f.q}</summary>
              <p>
                {f.a}
                {f.href ? (
                  <>
                    {" "}
                    <Link href={f.href} prefetch={false} className="text-link">
                      {FAQ_TEXT[lang].go}
                    </Link>
                  </>
                ) : null}
              </p>
            </details>
          ))}
        </div>
        <JsonLd data={faqLd(faqs)} />
      </section>
    </>
  );
}
