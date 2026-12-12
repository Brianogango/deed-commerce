import Link from "next/link";

import { AutoRow, AutoRowsToggle } from "@/components/AutoRow";
import { CampaignPoster } from "@/components/CampaignPoster";
import { RecentlyViewed } from "@/components/compare/RecentlyViewed";
import { HeroCarousel } from "@/components/HeroCarousel";
import { HomePhoto } from "@/components/HomePhoto";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { type CardNote, ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { ShelfArrows } from "@/components/ShelfArrows";
import { activeCampaign, availability, campaignIn, currentPrice, dealShowsIn, discountPct, modelKey, oneCardPerModel, productHref, sortProducts, totalStock } from "@/lib/catalog";
import { getHomeSlides, getLiveCampaigns, getLocations, getMenu, getProducts, type HomeSlide, slideProduct, type StoreCampaign } from "@/lib/erp/client";
import { splitListingId } from "@/lib/erp/from-erp";
import type { MenuDepartment, Product } from "@/lib/erp/types";
import { formatDate, formatKes, formatTimeLeft } from "@/lib/format";
import { homeLines, type HomeLine } from "@/lib/home-lines";
import { departmentKey, departmentPhoto, IDEA_PHOTOS, NEED_PHOTOS, PANEL_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { departmentHref } from "@/lib/nav";
import { CURRENT_PHASE } from "@/lib/site";
import { isStandin } from "@/lib/standin";
import { storesLd } from "@/lib/structured-data";

// Pre-built on the CDN; ERP webhooks refresh it within seconds of a change.
export const revalidate = 3600;

/** Under this, an item is a small extra: the "Small extras" shelf, picked up on the way to the till. */
const EXTRAS_MAX = 5000;
/** Products on each department aisle. */
const AISLE_SIZE = 8;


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

function Shelf({ eyebrow, title, href, linkLabel, products, now, notes, sid }: { eyebrow: React.ReactNode; title: string; href: string; linkLabel: string; products: Product[]; now: number; notes?: Map<string, CardNote>; sid?: string }) {
  if (!products.length) return null;
  const id = sid ?? href.replace(/[^a-z0-9]+/gi, "-");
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

/**
 * One department as an aisle: its scene photo with a headline and "from" price on the left, its
 * busiest categories as chips and a row of its products on the right. Every product department
 * gets one, so the home page walks the shopper past printers, CCTV and accessories, not only laptops.
 */
function Aisle({ dept, headline, from, products, now, labels }: { dept: MenuDepartment; headline: string; from?: number; products: Product[]; now: number; labels: { from: string; shopAll: string } }) {
  if (!products.length) return null;
  const href = departmentHref(dept.slug, dept.kind);
  const scene = departmentPhoto(dept.slug, dept.name);
  const cats = [...dept.categories].filter((c) => c.count > 0).sort((a, b) => b.count - a.count).slice(0, 5);
  return (
    <section className="section container hm-aisle" aria-labelledby={`aisle-${dept.slug}`}>
      <div className="hm-aisle-grid">
        <Link href={href} className="hm-aisle-banner" prefetch={false}>
          {scene ? <HomePhoto photo={scene} sizes="(max-width: 900px) 100vw, 320px" className="hm-aisle-photo" /> : null}
          <span className="hm-aisle-copy">
            <span className="eyebrow">{dept.name}</span>
            <strong className="hm-aisle-title" id={`aisle-${dept.slug}`}>
              {headline}
            </strong>
            {dept.blurb ? <span className="hm-aisle-text">{dept.blurb}</span> : null}
            {from ? (
              <span className="hm-aisle-from">
                {labels.from} <strong>{formatKes(from)}</strong>
              </span>
            ) : null}
            <span className="btn btn-light hm-aisle-go">
              {labels.shopAll} <Icon name="arrow-right" />
            </span>
          </span>
        </Link>
        <div className="hm-aisle-main">
          <div className="hm-aisle-bar">
            {cats.length > 1 ? (
              <nav className="chips chips-scroll hm-aisle-cats" aria-label={dept.name}>
                {cats.map((c) => (
                  <Link key={c.slug} href={`${href}?category=${encodeURIComponent(c.slug)}`} className="chip chip-sm" prefetch={false}>
                    {c.name}
                  </Link>
                ))}
              </nav>
            ) : (
              <span />
            )}
            {products.length > 4 ? <ShelfArrows target={`aisle-list-${dept.slug}`} prevIcon={<Icon name="chevron-left" />} nextIcon={<Icon name="chevron-right" />} /> : null}
          </div>
          <div className="shelf hm-aisle-shelf" id={`aisle-list-${dept.slug}`}>
            {products.map((p) => (
              <ProductCard key={p.id} product={p} now={now} prefetch={false} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** A small product card for the moving rows: photo, name and today's price. */
function LineCard({ product: p, now }: { product: Product; now: number }) {
  const deal = activeCampaign(p, now);
  return (
    <Link href={productHref(p)} className="hm-line-card" role="listitem" prefetch={false}>
      <span className="hm-line-img" aria-hidden="true">
        <ProductImage product={p} sizes="200px" />
        {deal ? <span className="deal-pill hm-line-pill">−{discountPct(deal)}%</span> : null}
      </span>
      <span className="hm-line-name">{p.name.split(" — ")[0]}</span>
      <span className="hm-line-price">
        <strong>{formatKes(currentPrice(p, now))}</strong>
        {deal ? <span className="price-was">{formatKes(deal.referencePrice)}</span> : null}
      </span>
    </Link>
  );
}

/**
 * A sample of every line the store carries (power backup, monitors, desktops, laptops, accessories…),
 * a row each, moving slowly by itself. Rows go in turn left and right; one button pauses them all.
 */
function MovingLines({ lines, now, t, icons }: { lines: HomeLine[]; now: number; t: { eyebrow: string; title: string; seeAll: (n: number) => string; names: Record<string, string> }; icons: { pause: React.ReactNode; play: React.ReactNode } }) {
  if (lines.length < 2) return null;
  return (
    <section className="section container hm-lines" aria-labelledby="lines" data-auto-rows>
      <div className="section-head">
        <div>
          <p className="eyebrow">{t.eyebrow}</p>
          <h2 className="t-h2" id="lines">
            {t.title}
          </h2>
        </div>
        <span className="section-actions">
          <AutoRowsToggle pauseIcon={icons.pause} playIcon={icons.play} />
        </span>
      </div>
      <div className="hm-lines-list">
        {lines.map((l, i) => {
          const name = l.name ?? t.names[l.key] ?? l.key;
          const id = `line-${l.key.replace(/[^a-z0-9]+/gi, "-")}`;
          return (
            <div key={l.key} className="hm-line">
              <div className="hm-line-head">
                <h3 className="hm-line-title">{name}</h3>
                {l.key === "more" ? null : (
                  <Link href={l.href} className="text-link hm-line-all" prefetch={false}>
                    {t.seeAll(l.count)} <Icon name="arrow-right" />
                  </Link>
                )}
              </div>
              <AutoRow id={id} label={name} reverse={i % 2 === 1}>
                {l.products.map((p) => (
                  <LineCard key={p.id} product={p} now={now} />
                ))}
              </AutoRow>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** A smaller department as a card: its photo and headline, its top three products as short rows, and a link to the rest. */
function DeptCard({ dept, headline, products, now, shopAll }: { dept: MenuDepartment; headline: string; products: Product[]; now: number; shopAll: string }) {
  const href = departmentHref(dept.slug, dept.kind);
  const scene = departmentPhoto(dept.slug, dept.name);
  return (
    <li className="hm-dept">
      <Link href={href} className="hm-dept-head" prefetch={false}>
        <span className="hm-dept-art" aria-hidden="true">
          {scene ? <HomePhoto photo={scene} sizes="(max-width: 900px) 90vw, 400px" /> : <Icon name={dept.icon} />}
        </span>
        <span className="eyebrow">{dept.name}</span>
        <strong className="hm-dept-title">{headline}</strong>
      </Link>
      <ul className="home-mini-list">
        {products.slice(0, 3).map((p) => (
          <li key={p.id}>
            <Link href={productHref(p)} className="home-mini" prefetch={false}>
              <span className="home-mini-img" aria-hidden="true">
                <ProductImage product={p} sizes="64px" />
              </span>
              <span className="home-mini-text">
                <span className="home-mini-name">{p.name.split(" — ")[0]}</span>
                <span className="home-mini-line t-muted">
                  <strong>{formatKes(currentPrice(p, now))}</strong>
                  {p.keySpecs[0] ?? p.categoryName}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={href} className="text-link hm-dept-all" prefetch={false}>
        {shopAll} <Icon name="arrow-right" />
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
  const [products, menu, campaigns, erpSlides, locations] = await Promise.all([getProducts(), getMenu(), getLiveCampaigns(now), getHomeSlides(now, lang), getLocations().catch(() => [])]);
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
    // Another model than the other slides show, so the carousel doesn't repeat a machine.
    const saving = renewed.find((p) => ![freshUnit, heroDeal].some((x) => x && modelKey(x) === modelKey(p))) ?? renewed[0];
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

  // A sample of every line, for the moving rows (these may repeat products from the shelves: it's a tour of the store).
  const lines = homeLines(sellable, menu.departments, now);

  // ------------------------------------------------ each product once across the shelves
  // (the carousel rotates, so its products still appear below: the deals shelf always shows the deals)
  // A renewed model counts once: its units share one card (oneCardPerModel).
  const shown = new Set<string>();
  const take = (list: Product[], n: number, min = 3) => {
    const out = oneCardPerModel(list, now).filter((p) => !shown.has(modelKey(p))).slice(0, n);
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

  // What Nairobi is buying: the ERP's laptops, ranked by this week's sales (soldLast7Days), then verified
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
    8,
  );
  const notes = new Map<string, CardNote>();
  for (const p of fast) {
    const left = p.mode === "new_stocked" ? totalStock(p) : 0;
    if ((p.soldLast7Days ?? 0) >= 1) notes.set(p.id, { text: t.reasonSold(p.soldLast7Days!), tone: "info" });
    else if (left > 0 && left <= 3) notes.set(p.id, { text: t.reasonLeft(left), tone: "warning" });
    else if (p.rating) notes.set(p.id, { text: t.reasonRated(p.rating.average.toFixed(1), p.rating.count), tone: "info" });
  }


  // ------------------------------------------------ the aisles: every product department, busiest first
  // Each takes products not shown above first, then tops up from its own department, so a small
  // department still fills its row. Laptops have their own sections (deals, by need, selling fast).
  // One card per renewed model here too, so the top-up and the "shop all" count don't repeat a model.
  const inDept = (slug: string) => sortProducts(oneCardPerModel(sellable.filter((p) => p.departmentSlug === slug), now), "best", now);
  const fromPrice = (list: Product[]) => (list.length ? Math.min(...list.map((p) => currentPrice(p, now))) : undefined);
  const aisles = menu.departments
    .filter((d) => d.kind === "products" && departmentKey(d.slug, d.name) !== "laptops")
    .map((d) => ({ dept: d, all: inDept(d.slug) }))
    .filter((a) => a.all.length)
    .sort((a, b) => b.all.length - a.all.length)
    .map(({ dept, all }) => {
      const fresh = take(all, AISLE_SIZE, 0);
      const freshKeys = new Set(fresh.map(modelKey));
      const products = [...fresh, ...all.filter((p) => !freshKeys.has(modelKey(p)))].slice(0, AISLE_SIZE);
      const key = departmentKey(dept.slug, dept.name);
      return { dept, products, count: all.length, from: fromPrice(all), headline: (key && t.aisleHeadlines[key]) || dept.name };
    });

  // Departments with a full row of products get an aisle; the rest share a grid of department cards.
  const fullAisles = aisles.filter((a) => a.count >= 4);
  const deptCards = aisles.filter((a) => a.count < 4);
  const aisleNode = (a: (typeof aisles)[number]) => (
    <Aisle key={a.dept.slug} dept={a.dept} headline={a.headline} from={a.from} products={a.products} now={now} labels={{ from: t.aisleFrom, shopAll: t.aisleShopAll(a.count) }} />
  );

  // Small extras: things under KES 5,000 that go with what's in the cart (mice, bags, toner, RAM, licences).
  const extrasAll = sortProducts(
    oneCardPerModel(sellable.filter((p) => !isLaptop(p) && currentPrice(p, now) <= EXTRAS_MAX), now),
    "best",
    now,
  );
  const extras = extrasAll.slice(0, 10);
  // "See more" goes to the department most of them are in, priced under the line.
  const extrasDept = [...extrasAll.reduce((m, p) => m.set(p.departmentSlug, (m.get(p.departmentSlug) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])[0]?.[0];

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
  const fromByDept = new Map(menu.departments.map((d) => [d.slug, fromPrice(sellable.filter((p) => p.departmentSlug === d.slug))]));

  // One photo per department for its tile: the best-selling stocked product with a real photo.
  const tilePhoto = new Map<string, Product>();
  for (const p of sortProducts(sellable, "best", now)) if (hasPhoto(p) && !tilePhoto.has(p.departmentSlug)) tilePhoto.set(p.departmentSlug, p);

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
          <ul>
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
                  {fromByDept.get(d.slug) ? <span className="hm-cat-from">{t.catFrom(formatKes(fromByDept.get(d.slug)!))}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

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

      {/* ------------------------------------------------ a moving row for every line: power backup, monitors, desktops, laptops, accessories… */}
      <MovingLines
        lines={lines}
        now={now}
        t={{ eyebrow: t.linesEyebrow, title: t.linesTitle, seeAll: t.linesSeeAll, names: t.lines }}
        icons={{ pause: <Icon name="pause" />, play: <Icon name="play" /> }}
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
      ) : null}

      {/* ------------------------------------------------ the first aisle (the busiest department after laptops) */}
      {fullAisles.slice(0, 1).map(aisleNode)}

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

      {fullAisles.slice(1, 2).map(aisleNode)}

      {/* ------------------------------------------------ what's selling, and why (every department) */}
      <Shelf eyebrow={t.fastEyebrow} title={t.fastTitle} href="/deals" sid="fast" linkLabel={t.fastAll} products={fast} now={now} notes={notes} />

      {/* ------------------------------------------------ small extras: the things picked up on the way to the till */}
      {extras.length >= 3 ? (
        <Shelf
          eyebrow={t.extrasEyebrow(formatKes(EXTRAS_MAX))}
          title={t.extrasTitle}
          href={extrasDept ? `/c/${extrasDept}?max=${EXTRAS_MAX}` : "/deals"}
          linkLabel={t.extrasAll}
          products={extras}
          now={now}
        />
      ) : null}

      {/* ------------------------------------------------ the rest of the store, one aisle per department */}
      {fullAisles.slice(2).map(aisleNode)}

      {/* ------------------------------------------------ smaller departments, side by side */}
      {deptCards.length ? (
        <section className="section container" aria-labelledby="more-depts">
          <SectionHead id="more-depts" eyebrow={t.deptMoreEyebrow} title={t.deptMoreTitle} />
          <ul className="hm-depts">
            {deptCards.map((a) => (
              <DeptCard key={a.dept.slug} dept={a.dept} headline={a.headline} products={a.products} now={now} shopAll={t.aisleShopAll(a.count)} />
            ))}
          </ul>
        </section>
      ) : null}

      {/* ------------------------------------------------ business, as a full-width photo banner */}
      <section className="section container home-trio cols-1">
        <Link href="/business" className="home-biz" prefetch={false}>
          <HomePhoto photo={PANEL_PHOTOS.business} sizes="100vw" className="home-biz-photo" />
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

    </>
  );
}
