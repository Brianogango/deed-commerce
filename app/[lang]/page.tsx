import Link from "next/link";

import { brandLogo } from "@/lib/brand-logos";
import { hasBrand } from "@/lib/erp/from-erp";
import { CampaignPoster } from "@/components/CampaignPoster";
import { RecentlyViewed } from "@/components/compare/RecentlyViewed";
import { HeroCarousel } from "@/components/HeroCarousel";
import { HomePhoto } from "@/components/HomePhoto";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { GUIDES } from "@/lib/guides/content";
import { homeLines } from "@/lib/home-lines";
import { AI_TEXT } from "@/components/ai/text";
import { assistantMode } from "@/lib/ai/assistant";
import { GRADE_ROWS, GRADE_ROWS_SW } from "@/lib/grades";

import { Stars } from "@/components/reviews/Stars";
import { latestPublishedReviews, storeReviewSummary } from "@/lib/reviews";
import { type CardNote, ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { TrendingRotator } from "@/components/TrendingRotator";
import { ShelfArrows } from "@/components/ShelfArrows";
import {
  activeCampaign,
  availability,
  campaignIn,
  modelName,
  currentPrice,
  dealShowsIn,
  discountPct,
  modelKey,
  oneCardPerModel,
  productHref,
  sortProducts,
  totalStock,
} from "@/lib/catalog";
import {
  getDeliveryRates,
  getHomeSlides,
  getLiveCampaigns,
  getLocations,
  getMenu,
  getProducts,
  type HomeSlide,
  slideProduct,
  type StoreCampaign,
} from "@/lib/erp/client";
import { splitListingId } from "@/lib/erp/from-erp";
import type { Product } from "@/lib/erp/types";
import { formatDate, formatKes, formatTimeLeft } from "@/lib/format";
import { NEED_PHOTOS, PANEL_PHOTOS } from "@/lib/home-photos";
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

export async function generateMetadata({ params }: PageProps<"/[lang]">) {
  const { lang, t } = await pageLang(params);
  // The home title already names the shop, so it skips the "· Deed Technologies" template.
  return { title: { absolute: t.meta.title }, ...pageMeta(lang, "/") };
}

/** Products with their own photo first: they sell the page better than an illustration. */
const hasPhoto = (p: Product) =>
  Boolean(p.images[0] && !isStandin(p.images[0]));
const byPhoto = (a: Product, b: Product) =>
  Number(hasPhoto(b)) - Number(hasPhoto(a));

function SectionHead({
  id,
  eyebrow,
  title,
  href,
  linkLabel,
  arrows,
}: {
  id: string;
  eyebrow: React.ReactNode;
  title: string;
  href?: string;
  linkLabel?: string;
  arrows?: string;
}) {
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
          {arrows ? (
            <ShelfArrows
              target={arrows}
              prevIcon={<Icon name="chevron-left" />}
              nextIcon={<Icon name="chevron-right" />}
            />
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

/** A titled row of product cards. It moves only when the shopper swipes or uses the arrows. */
function Shelf({
  eyebrow,
  title,
  href,
  linkLabel,
  products,
  now,
  notes,
  sid,
}: {
  eyebrow: React.ReactNode;
  title: string;
  href: string;
  linkLabel: string;
  products: Product[];
  now: number;
  notes?: Map<string, CardNote>;
  sid?: string;
}) {
  if (!products.length) return null;
  const id = sid ?? href.replace(/[^a-z0-9]+/gi, "-");
  return (
    <section
      className="section container home-shelf"
      aria-labelledby={`shelf-${id}`}
    >
      <SectionHead
        id={`shelf-${id}`}
        eyebrow={eyebrow}
        title={title}
        href={href}
        linkLabel={linkLabel}
        arrows={`shelf-list-${id}`}
      />
      <div id={`shelf-list-${id}`} className="shelf">
        {products.map((p) => (
          <ProductCard
            key={p.id}
            product={p}
            now={now}
            note={notes?.get(p.id)}
            prefetch={false}
          />
        ))}
      </div>
    </section>
  );
}

/** Deed's warranty on renewed laptops, as the "Why buy from Deed" strip promises. */
const RENEWED_WARRANTY_MONTHS = 6;

const FAQ_TEXT = texts({
  en: {
    eyebrow: "Before you buy",
    title: "Questions people ask",
    more: "More in the help centre",
    go: "Read more",
  },
  sw: {
    eyebrow: "Kabla ya kununua",
    title: "Maswali wanayouliza watu",
    more: "Zaidi kwenye kituo cha msaada",
    go: "Soma zaidi",
  },
});

const TRUST_ICONS = [
  "screwdriver-wrench",
  "shield-halved",
  "store",
  "rotate-left",
];

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang, t: dict } = await pageLang(params);
  const t = dict.home;
  const now = Date.now();
  const [
    products,
    menu,
    campaigns,
    erpSlides,
    locations,
    rates,
    reviews,
    reviewSummary,
  ] = await Promise.all([
    getProducts(),
    getMenu(),
    getLiveCampaigns(now),
    getHomeSlides(now, lang),
    getLocations().catch(() => []),
    getDeliveryRates().catch(() => []),
    latestPublishedReviews(3),
    storeReviewSummary(),
  ]);
  const faqs = homeFaqs(
    lang,
    deliverySummary(rates),
    Number(process.env.DELIVERY_FEE_NAIROBI ?? 350),
    RENEWED_WARRANTY_MONTHS,
  ).filter((f) => CURRENT_PHASE >= 3 || f.href !== "/trade-in");
  const sellable = products.filter((p) => availability(p).orderable);

  // The live campaign the ERP placed on the home page, and its best deal (one with a poster first).
  const campaign = campaignIn(products, campaigns, "home_banner", now);
  const posters = campaigns.find((c) => c.id === campaign?.id)?.posters;
  const posterOf = (p: Product) =>
    posters?.byProduct[splitListingId(p.id).productId];
  // Without a live campaign there are no banner deals (an undefined id would match every product without one).
  const bannerProducts = sellable.filter((p) =>
    dealShowsIn(p, campaigns, "home_banner", now),
  );
  const dealsFor = (id: string) =>
    sortProducts(
      bannerProducts.filter((p) => p.campaign?.campaignId === id),
      "best",
      now,
    );
  const bannerDeals = campaign ? dealsFor(campaign.id) : [];
  const heroDeal =
    bannerDeals.find(posterOf) ?? bannerDeals.find(hasPhoto) ?? bannerDeals[0];

  const renewed = sellable
    .filter((p) => p.mode === "deed_renewed")
    .sort((a, b) =>
      (b.unit?.passport.testedAt ?? "").localeCompare(
        a.unit?.passport.testedAt ?? "",
      ),
    );
  // The banner and the passport show a laptop with its own photo when one has it: a drawing under
  // "tested and shown" undoes the promise.
  // ...and not the model the sale slide already shows, so the first two slides don't repeat a machine.
  const notOnSale = renewed.filter(
    (p) => !heroDeal || modelKey(p) !== modelKey(heroDeal),
  );
  const freshUnit =
    notOnSale.find(hasPhoto) ??
    notOnSale[0] ??
    renewed.find(hasPhoto) ??
    renewed[0];

  // "Black November · ends in 2d 13h", kept current in the browser by ChromeMotion (the page is rebuilt hourly).
  const saleLeft = campaign ? (
    <>
      {campaign.name} · {dict.chrome.endsIn.toLowerCase()}{" "}
      <span data-ends-at={campaign.endsAt} data-lang={lang}>
        {formatTimeLeft(campaign.endsAt, now, lang)}
      </span>
    </>
  ) : null;

  // ------------------------------------------------ carousel: the ERP's slides, or four built from live data
  const defaults: HomeSlide[] = [];
  // One slide per live campaign the ERP placed on the home banner (E-commerce → Promotions), at most three:
  // its best deal on the store (one with a poster first), only when orderable. A campaign without eligible stock
  // has nothing a shopper can see or buy here, so it gets no slide.
  // Without the ERP's campaign list (the sample catalogue), the deal the products carry stands in.
  const bannerCampaigns: StoreCampaign[] = campaigns.length
    ? campaigns
        .filter(
          (c) =>
            c.placements.includes("home_banner") &&
            bannerProducts.some((p) => p.campaign?.campaignId === c.id),
        )
        .slice(0, 3)
    : campaign
      ? [
          {
            id: campaign.id,
            name: campaign.name,
            startsAt: "",
            endsAt: campaign.endsAt,
            placements: ["home_banner"],
            productIds: [],
            posters: { byProduct: {}, alt: campaign.name },
          },
        ]
      : [];
  for (const c of bannerCampaigns) {
    const deals = dealsFor(c.id);
    const byPoster = (p: Product) =>
      c.posters.byProduct[splitListingId(p.id).productId];
    const hero = deals.find(byPoster) ?? deals.find(hasPhoto) ?? deals[0];
    if (!hero) continue;
    const maxPct = Math.max(
      0,
      ...deals.map((p) => discountPct(activeCampaign(p, now)!)),
    );
    // "Up to 3% off" sells nothing: under 10% the shilling saving leads ("Save up to KES 1,000").
    const maxSave = Math.max(
      0,
      ...deals.map(
        (p) => activeCampaign(p, now)!.referencePrice - currentPrice(p, now),
      ),
    );
    defaults.push({
      id: `sale-${c.id}`,
      label: c.name,
      eyebrow: `${c.name} · ${dict.chrome.endsIn.toLowerCase()} ${formatTimeLeft(c.endsAt, now, lang)}`,
      title:
        maxPct >= 10
          ? t.slideSale.title(maxPct)
          : maxSave > 0
            ? t.slideSale.titleSave(formatKes(maxSave))
            : c.name,
      text: t.slideSale.text(formatDate(c.endsAt, lang)),
      button: t.slideSale.button,
      link: c.posters.link ?? "/deals",
      tone: "campaign",
      productId: hero?.id,
      image: (hero && byPoster(hero)) ?? c.posters.wide,
      imageAlt: c.posters.alt,
    });
  }
  if (freshUnit?.unit) {
    const tested = freshUnit.unit.passport.testedAt;
    const eyebrow =
      Date.parse(tested) <= now
        ? t.slideNew.eyebrow(formatDate(tested, lang))
        : t.renewedEyebrow;
    defaults.push({
      id: "new",
      label: t.slideNew.label,
      eyebrow,
      title: t.slideNew.title,
      text: t.slideNew.text,
      button: t.slideNew.button,
      link: "/c/laptops",
      tone: "light",
      productId: freshUnit.id,
    });
  }
  if (CURRENT_PHASE >= 3) {
    const saving = renewed
      .filter(
        (p) => p.departmentSlug === "laptops" && availability(p).orderable,
      )
      .sort((a, b) => currentPrice(a, now) - currentPrice(b, now))[0];
    defaults.push({
      id: "lipa",
      label: t.slideLipa.label,
      eyebrow: t.slideLipa.eyebrow,
      title: t.slideLipa.title,
      text: t.slideLipa.text,
      button: t.slideLipa.button,
      link: saving ? `/lipa-pole-pole?product=${saving.id}` : "/lipa-pole-pole",
      tone: "light",
      productId: saving?.id,
    });
    defaults.push({
      id: "trade",
      label: t.slideTrade.label,
      eyebrow: t.slideTrade.eyebrow,
      title: t.slideTrade.title,
      text: t.slideTrade.text,
      button: t.slideTrade.button,
      link: "/trade-in",
      tone: "light",
    });
  }
  const eligibleSlides = erpSlides.filter((s) => {
    const product = slideProduct(s.productId, sellable, (p) =>
      currentPrice(p, now),
    );
    if (s.productId && !product) return false;
    if (s.tone !== "campaign" && !/^\/(sw\/)?deals(?:[?#]|$)/.test(s.link))
      return true;
    // Unlinked marketing artwork cannot establish which sale is still available.
    return product
      ? dealShowsIn(product, campaigns, "home_banner", now)
      : bannerCampaigns.some((c) => s.id === c.id || s.id === `sale-${c.id}`);
  });
  const slides = eligibleSlides.length ? eligibleSlides : defaults;
  // A banner says "all 10 checks passed" only when they all did; otherwise just the grade, so a promotion
  // doesn't put a failed check in the headline (the product page shows every check).
  const unitChip = (p: Product) => {
    const checks = p.unit!.passport.checks;
    const passed = checks.filter((c) => c.passed).length;
    return passed === checks.length
      ? t.passChip(p.unit!.passport.grade, passed, checks.length)
      : t.gradeChip(p.unit!.passport.grade);
  };
  const chipFor = (s: HomeSlide, p?: Product) =>
    s.id === "lipa"
      ? t.slideLipa.chip
      : s.id === "trade"
        ? t.slideTrade.chip
        : p?.unit
          ? unitChip(p)
          : undefined;
  // A campaign slide's "ends in" is kept current in the browser by ChromeMotion, like the top bar.
  const saleEyebrow = (s: HomeSlide) => {
    const c =
      !eligibleSlides.length && s.id.startsWith("sale-")
        ? bannerCampaigns.find((x) => `sale-${x.id}` === s.id)
        : undefined;
    return c ? (
      <>
        {c.name} · {dict.chrome.endsIn.toLowerCase()}{" "}
        <span data-ends-at={c.endsAt} data-lang={lang}>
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
    const visualProduct =
      p ??
      (s.id === "trade"
        ? ([...renewed].reverse().find(hasPhoto) ?? renewed[renewed.length - 1])
        : undefined);
    return (
      <div
        key={s.id}
        className={`hc-card${s.tone === "campaign" ? " is-campaign" : ""}`}
      >
        <div className="hc-copy">
          {s.eyebrow ? (
            <p className="eyebrow hc-eyebrow">{saleEyebrow(s) ?? s.eyebrow}</p>
          ) : null}
          <h2 className="hc-title">{s.title}</h2>
          {s.text ? <p className="hc-text">{s.text}</p> : null}
          <Link
            href={s.link}
            className="btn btn-primary btn-lg hc-go"
            prefetch={false}
          >
            {s.button ?? t.slideButton} <Icon name="arrow-right" />
          </Link>
        </div>
        {/* A poster the ERP described (imageAlt) is read out; otherwise the visual repeats the copy and is hidden. */}
        <div
          className="hc-visual"
          aria-hidden={s.image && s.imageAlt ? undefined : true}
        >
          {s.image ? (
            <CampaignPoster
              image={s.image}
              alt={s.imageAlt ?? ""}
              sizes="(max-width: 900px) 90vw, 560px"
              className="hc-poster"
              priority={i === 0}
            />
          ) : visualProduct ? (
            <span className="hc-product">
              <ProductImage
                product={visualProduct}
                sizes="(max-width: 900px) 46vw, 520px"
                priority={i === 0}
              />
            </span>
          ) : null}
          {p ? (
            <span className="hc-price">
              <span className="hc-price-name">{modelName(p.name)}</span>
              <span className="hc-price-row">
                <strong>{formatKes(currentPrice(p, now))}</strong>
                {deal ? (
                  <span className="price-was">
                    {formatKes(deal.referencePrice)}
                  </span>
                ) : null}
                {deal ? (
                  <span className="deal-pill">−{discountPct(deal)}%</span>
                ) : null}
              </span>
              <span className="price-vat" style={{ alignSelf: "flex-start" }}>
                {dict.cart.excludesVat}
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
    const out = [...oneCardPerModel(list, now)]
      .sort(byPhoto)
      .filter((p) => !shown.has(modelKey(p)))
      .slice(0, n);
    if (out.length < min) return [];
    out.forEach((p) => shown.add(modelKey(p)));
    return out;
  };

  // Near the top of the page only products with their own photo, when there are enough to fill a row:
  // a drawing beside real photos makes the shop look unfinished.
  const photoFirst = (list: Product[], min = 4) =>
    list.filter(hasPhoto).length >= min ? list.filter(hasPhoto) : list;
  const allDeals = sortProducts(
    sellable.filter((p) => dealShowsIn(p, campaigns, "deals_row", now)),
    "best",
    now,
  );
  const deals = take(photoFirst(allDeals), 8);
  // No deals in the ERP today: the row keeps its place with the newest Deed-tested laptops (their real prices).
  const freshRenewed = deals.length ? [] : take(photoFirst(renewed), 8);
  const freshLaptops =
    deals.length || freshRenewed.length
      ? []
      : take(
          sortProducts(
            sellable.filter((p) => p.departmentSlug === "laptops"),
            "best",
            now,
          ),
          8,
        );

  // Laptops by need: a real "from" price for each, from what's in stock.
  const laptops = sellable.filter((p) => p.departmentSlug === "laptops");
  const cheapest = (list: Product[]) =>
    [...list].sort((a, b) => currentPrice(a, now) - currentPrice(b, now))[0];
  // The price is the cheapest match; the small picture is the cheapest match that has its own photo
  // (the cheapest is often a unit not yet photographed, which showed as a grey laptop icon).
  const need = <K extends string>(key: K, href: string, list: Product[]) => ({
    key,
    href,
    pick: cheapest(list),
    shown: cheapest(list.filter(hasPhoto)) ?? cheapest(list),
  });
  const needs = [
    need(
      "students" as const,
      "/c/laptops?max=30000",
      laptops.filter((p) => currentPrice(p, now) <= 30000),
    ),
    need(
      "business" as const,
      "/guides/laptops-for-business-kenya",
      laptops.filter((p) =>
        /thinkpad|elitebook|latitude|probook/i.test(p.name),
      ),
    ),
    need(
      "performance" as const,
      "/search?q=core+i7",
      laptops.filter(
        (p) =>
          /i7|ryzen 7/i.test(p.attributes.processor ?? p.name) ||
          /16|32/.test(p.attributes.memory ?? ""),
      ),
    ),
  ].filter((n): n is typeof n & { pick: Product; shown: Product } =>
    Boolean(n.pick),
  );

  // Trending now (was "What Nairobi is buying"): the ERP's laptops, ranked by this week's sales (soldLast7Days), then verified
  // reviews, then those with their own photo and the most in stock. A card says why only from real data.
  const isLaptop = (p: Product) =>
    p.departmentSlug === "laptops" || /laptop|notebook/i.test(p.departmentSlug);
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
    oneCardPerModel(photoFirst(ranked), now).filter(
      (p) => !isLaptop(p) || laptopsInFast++ < 3,
    ),
    12,
  );
  // "Trending now" turns through sets of four: only whole sets, so the grid never shows a gap.
  // Cards left over are handed back, so the rows below can still show them.
  if (fast.length > 4)
    fast
      .splice(fast.length - (fast.length % 4))
      .forEach((p) => shown.delete(modelKey(p)));
  const notes = new Map<string, CardNote>();
  for (const p of fast) {
    if ((p.soldLast7Days ?? 0) >= 1)
      notes.set(p.id, { text: t.reasonSold(p.soldLast7Days!), tone: "info" });
    else if (p.rating)
      notes.set(p.id, {
        text: t.reasonRated(p.rating.average.toFixed(1), p.rating.count),
        tone: "info",
      });
  }

  // Popular searches: laptops under 30k, then the busiest category of every product department.
  const picks = [
    {
      key: "under30",
      label: t.quick.under30,
      icon: "laptop",
      href: "/c/laptops?max=30000",
    },
    ...menu.departments
      .filter((d) => d.kind === "products")
      .flatMap((d) => {
        const c = [...d.categories]
          .filter((x) => x.count > 0)
          .sort((a, b) => b.count - a.count)[0];
        return c
          ? [
              {
                key: `${d.slug}-${c.slug}`,
                label: c.name,
                icon: d.icon,
                href: `${departmentHref(d.slug, d.kind)}?category=${encodeURIComponent(c.slug)}`,
              },
            ]
          : [];
      }),
    {
      key: "today",
      label: t.quick.today,
      icon: "store",
      href: "/c/laptops?today=1",
    },
  ];
  // Phones: three accessories in a row under the first products (photos first), from the accessories department.
  const accDept = menu.departments.find(
    (d) => d.kind === "products" && /access/i.test(`${d.slug} ${d.name}`),
  );
  const accessories = accDept
    ? take(
        photoFirst(
          sellable.filter((p) => p.departmentSlug === accDept.slug),
          3,
        ),
        3,
        3,
      )
    : [];
  // ------------------------------------------------ laptops by need, and the photo panel
  const needsNode = needs.length ? (
    <section className="section container" aria-labelledby="needs">
      <SectionHead
        id="needs"
        eyebrow={t.needEyebrow}
        title={t.needTitle}
        href="/c/laptops"
        linkLabel={t.allLaptops}
      />
      <ul className="home-needs">
        {needs.map((n) => (
          <li key={n.key}>
            <Link href={n.href} className="home-need" prefetch={false}>
              <span className="home-need-img">
                <HomePhoto
                  photo={NEED_PHOTOS[n.key]}
                  sizes="(max-width: 900px) 80vw, 400px"
                />
                <span className="home-need-pick" aria-hidden="true">
                  <ProductImage product={n.shown} sizes="96px" />
                </span>
              </span>
              <span className="home-need-text">
                <strong>{t.needs[n.key].title}</strong>
                <span>{t.needs[n.key].line}</span>
                <span className="home-need-from">
                  {t.fromPrice}{" "}
                  <strong>{formatKes(currentPrice(n.pick, now))}</strong>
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
  const bizNode = (
    <section className="section container home-trio cols-1">
      <Link href="/business" className="home-biz" prefetch={false}>
        <HomePhoto
          photo={PANEL_PHOTOS.business}
          sizes="100vw"
          className="home-biz-photo"
        />
        <span className="eyebrow">{t.bizEyebrow}</span>
        <strong className="home-biz-title">{t.bizTitle}</strong>
        <span className="home-biz-text">{t.bizText}</span>
        <span className="btn btn-light home-biz-go">{t.bizCta}</span>
      </Link>
    </section>
  );
  // ------------------------------------------------ "Tell us what you need": a question box under the first products. It opens
  // Ask Deed with the question already asked (answers come from the live catalogue), or the search where the
  // assistant is off.
  const askOn = assistantMode() !== "off";
  const starters = AI_TEXT[lang].starters;
  const askNode = (
    <section className="section container" aria-labelledby="home-ask">
      <div className="home-ask">
        <div className="home-ask-copy">
          <p className="eyebrow">{t.askEyebrow}</p>
          <h2 className="t-h2" id="home-ask">
            {t.askTitle}
          </h2>
          <p className="t-body2">{askOn ? t.askLede : t.askLedeSearch}</p>
        </div>
        <form
          className="home-ask-form"
          action={askOn ? "/ai" : "/search"}
          method="get"
          role="search"
        >
          <label htmlFor="home-ask-q" className="visually-hidden">
            {t.askTitle}
          </label>
          <input
            id="home-ask-q"
            name="q"
            type="search"
            maxLength={300}
            placeholder={starters[0]}
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primary">
            {askOn ? t.askGo : t.askSearch}
          </button>
        </form>
        <ul className="home-ask-starters" aria-label={t.askTry}>
          {starters.map((q) => (
            <li key={q}>
              <Link
                href={`${askOn ? "/ai" : "/search"}?q=${encodeURIComponent(q)}`}
                prefetch={false}
              >
                {q}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );

  // ------------------------------------------------ the grade ladder: what each grade means, with how many of each are in
  // stock right now and the lowest price, from the live units (a static ladder can't say either).
  const gradeRows = lang === "sw" ? GRADE_ROWS_SW : GRADE_ROWS;
  const ladder = (["A", "B"] as const)
    .map((g) => {
      const units = renewed.filter((p) => p.unit?.passport.grade === g);
      return {
        g,
        count: units.length,
        from: units.length
          ? Math.min(...units.map((p) => currentPrice(p, now)))
          : 0,
      };
    })
    .filter((x) => x.count > 0);
  const ladderNode = ladder.length ? (
    <section className="section container" aria-labelledby="home-grades">
      <SectionHead
        id="home-grades"
        eyebrow={t.gradesEyebrow}
        title={t.gradesTitle}
        href="/help/grades"
        linkLabel={t.gradesGuide}
      />
      <ul className="home-grades">
        {ladder.map(({ g, count, from }) => (
          <li key={g}>
            <Link
              href={`/search?q=${encodeURIComponent(`grade ${g}`)}`}
              className="home-grade"
              prefetch={false}
            >
              <span className="home-grade-badge" aria-hidden="true">
                {g}
              </span>
              <strong>{t.gradeName(g)}</strong>
              <span className="home-grade-stock">
                {t.gradeStock(count)} · {t.gradeFrom(formatKes(from))}
              </span>
              <dl>
                {gradeRows.slice(0, 4).map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd>{g === "A" ? r.a : r.b}</dd>
                  </div>
                ))}
              </dl>
              <span className="home-grade-more">
                {t.gradeShop(g)} <Icon name="arrow-right" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="t-small t-muted home-grades-note">{t.gradesNote}</p>
    </section>
  ) : null;

  // ------------------------------------------------ a row for every kind of product the store carries (variety), each one
  // sideways-scrolling row like "Fresh off the bench": up to 12 products not shown higher up, photos first, and only
  // when there are at least 4 to fill it. Laptops first, then the fullest lines. (They were 1,300px bands each; the
  // fix for that was a compact row, not no rows.)
  const aisles = homeLines(sellable, menu.departments, now)
    .map((l) => ({ l, items: take(l.products, 12) }))
    .filter(({ l, items }) => {
      if (items.length >= 4) return true;
      items.forEach((p) => shown.delete(modelKey(p)));
      return false;
    })
    .sort(
      (a, b) =>
        Number(b.l.key === "laptops") - Number(a.l.key === "laptops") ||
        b.l.products.length - a.l.products.length,
    );
  const aisleNodes = aisles.map(({ l, items }) => (
    <Shelf
      key={l.key}
      sid={`aisle-${l.key.replace(/[^a-z0-9]+/gi, "-")}`}
      eyebrow={t.catFrom(formatKes(l.from))}
      title={l.name ?? t.lines[l.key] ?? l.key}
      href={l.href}
      linkLabel={t.aisleShopAll(l.products.length)}
      products={items}
      now={now}
      notes={notes}
    />
  ));

  // ------------------------------------------------ shop by department: one compact row of tiles, in place of a
  // full product row for every line (the page was ten screens long and showed products twice)
  // IT services (installation, repairs, support) keeps a tile too: it is half of what Deed sells.
  // Counted from what can be bought now, like the menu and the department pages (the ERP's count includes sold-out units).
  const forSaleIn = (slug: string) =>
    oneCardPerModel(
      sellable.filter((p) => p.departmentSlug === slug),
      now,
    ).length;
  const deptTiles = [
    ...menu.departments
      .filter((d) => d.kind === "products" && forSaleIn(d.slug) > 0)
      .slice(0, 8),
    ...menu.departments.filter((d) => d.kind === "services").slice(0, 1),
  ].map((d) => ({
    d,
    count: forSaleIn(d.slug),
    photo:
      d.kind === "products"
        ? sellable.find((p) => p.departmentSlug === d.slug && hasPhoto(p))
        : undefined,
  }));
  // ------------------------------------------------ brands we stock: the makers a visitor knows, from what is on sale now
  // (most products first). A brand's own mark where one is on file (lib/brand-logos.ts), else its name.
  const brandCounts = new Map<
    string,
    { name: string; slug: string; count: number }
  >();
  for (const p of sellable) {
    if (!hasBrand(p)) continue;
    const b = brandCounts.get(p.brandSlug) ?? {
      name: p.brand,
      slug: p.brandSlug,
      count: 0,
    };
    b.count++;
    brandCounts.set(p.brandSlug, b);
  }
  const brands = [...brandCounts.values()]
    .sort(
      (a, b) =>
        Number(Boolean(brandLogo(b.name))) -
          Number(Boolean(brandLogo(a.name))) || b.count - a.count,
    )
    .slice(0, 12)
    .sort((a, b) => b.count - a.count);
  // A slow, endless row: the set is repeated until one copy is wider than the page, then drawn twice so
  // the loop has no seam. The second copy is for the eye only (hidden from screen readers and Tab).
  const brandLoop: typeof brands = [];
  while (brands.length && brandLoop.length < 12) brandLoop.push(...brands);
  const brandTile = (b: (typeof brands)[number], i: number, copy: boolean) => {
    const logo = brandLogo(b.name);
    return (
      <li
        key={`${copy ? "b" : "a"}-${i}-${b.slug}`}
        aria-hidden={copy || i >= brands.length ? true : undefined}
      >
        <Link
          href={`/brands/${b.slug}`}
          className="home-brand"
          aria-label={t.brandsLink(b.name, b.count)}
          tabIndex={copy || i >= brands.length ? -1 : undefined}
          style={
            logo ? ({ "--brand": logo.hex } as React.CSSProperties) : undefined
          }
        >
          {logo ? (
            <svg viewBox={logo.viewBox} aria-hidden="true" focusable="false">
              <path d={logo.path} />
            </svg>
          ) : (
            <span className="home-brand-name" aria-hidden="true">
              {b.name}
            </span>
          )}
        </Link>
      </li>
    );
  };
  const brandsNode =
    brands.length >= 4 ? (
      <section className="section container" aria-labelledby="home-brands">
        <SectionHead
          id="home-brands"
          eyebrow={t.brandsEyebrow}
          title={t.brandsTitle}
        />
        <div
          className="home-brands"
          style={
            {
              "--brand-secs": `${brandLoop.length * 3.5}s`,
            } as React.CSSProperties
          }
        >
          <ul className="home-brands-track">
            {brandLoop.map((b, i) => brandTile(b, i, false))}
            {brandLoop.map((b, i) => brandTile(b, i, true))}
          </ul>
        </div>
      </section>
    ) : null;

  const deptNode = deptTiles.length ? (
    <section className="section container" aria-labelledby="shop-by-category">
      <SectionHead
        id="shop-by-category"
        eyebrow={t.catsEyebrow}
        title={t.catsTitle}
        href="/search"
        linkLabel={t.catsViewAll}
      />
      <ul className="hm-depts">
        {deptTiles.map(({ d, count, photo }) => (
          <li key={d.slug}>
            <Link
              href={departmentHref(d.slug, d.kind)}
              className="hm-dept"
              prefetch={false}
            >
              <span className="hm-dept-img" aria-hidden="true">
                {photo ? (
                  <ProductImage product={photo} sizes="160px" />
                ) : (
                  <Icon name={d.icon ?? "box-open"} />
                )}
              </span>
              <strong>{d.name}</strong>
              <span>
                {d.kind === "services" ? t.catsServices : t.catsTile(count)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  return (
    <>
      <h1 className="visually-hidden">{t.h1}</h1>
      {storesLd(locations).length ? (
        <JsonLd data={storesLd(locations)} />
      ) : null}

      {/* ------------------------------------------------ carousel (A1.2): offers, set in the ERP */}
      <div className="container home-carousel">
        <HeroCarousel
          slides={slideNodes}
          labels={slides.map((s) => s.label)}
          t={{
            region: t.carousel,
            prev: t.prevSlide,
            next: t.nextSlide,
            slideOf: t.slideOf,
            pause: t.pauseSlides,
            play: t.playSlides,
          }}
          icons={{
            prev: <Icon name="chevron-left" />,
            next: <Icon name="chevron-right" />,
            pause: <Icon name="pause" />,
            play: <Icon name="play" />,
          }}
        />
      </div>

      {/* ------------------------------------------------ phones: every department as a round icon, one tap from the first screen */}
      {deptTiles.length ? (
        <nav className="container hm-cat-icons" aria-label={t.catsTitle}>
          <ul>
            {deptTiles.map(({ d }) => (
              <li key={d.slug}>
                <Link href={departmentHref(d.slug, d.kind)} prefetch={false}>
                  <span className="hm-cat-icon" aria-hidden="true">
                    <Icon name={d.icon ?? "box-open"} />
                  </span>
                  <span className="hm-cat-name">{d.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {/* ------------------------------------------------ offers first: products in the first screen, straight under the carousel */}
      {deals.length ? (
        <Shelf
          eyebrow={saleLeft ?? t.dealsEyebrowPlain}
          title={t.dealsTitle}
          href="/deals"
          linkLabel={t.allDeals(oneCardPerModel(allDeals, now).length)}
          products={deals}
          now={now}
        />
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

      {/* ------------------------------------------------ phones: Lipa Pole Pole, then three accessories in a row */}
      <section
        className="container hm-phone-only"
        aria-label={t.ways.lipa.title}
      >
        <div className="hm-lpp">
          <span className="hm-lpp-icon" aria-hidden="true">
            <Icon name="wallet" />
          </span>
          <span className="hm-lpp-text">
            <strong>{t.ways.lipa.title}</strong>
            <span>{t.ways.lipa.text}</span>
          </span>
          <Link
            href="/lipa-pole-pole"
            className="hm-lpp-go"
            prefetch={false}
            aria-label={t.ways.lipa.cta}
          >
            <Icon name="arrow-right" />
          </Link>
        </div>
      </section>
      {accDept && accessories.length === 3 ? (
        <section
          className="container hm-phone-only hm-acc"
          aria-labelledby="hm-acc-title"
        >
          <div className="hm-acc-head">
            <h2 id="hm-acc-title">{accDept.name}</h2>
            <Link
              href={departmentHref(accDept.slug, accDept.kind)}
              className="text-link"
              prefetch={false}
            >
              {t.seeAll}
            </Link>
          </div>
          <ul>
            {accessories.map((p) => (
              <li key={p.id}>
                <Link
                  href={productHref(p)}
                  className="hm-acc-card"
                  prefetch={false}
                >
                  <span className="hm-acc-img">
                    <ProductImage product={p} sizes="30vw" />
                  </span>
                  <span className="hm-acc-name">{modelName(p.name)}</span>
                  <strong className="hm-acc-price">
                    {formatKes(currentPrice(p, now))}
                  </strong>
                  <span className="hm-acc-note">
                    {availability(p, lang).short}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {askNode}

      {/* ------------------------------------------------ popular searches and why Deed, as one band under the first products */}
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
        <RecentlyViewed title={t.pickUp} availableOnly limit={4} />
      </div>

      {/* ------------------------------------------------ what's selling, and why (every department) */}
      {fast.length ? (
        <section
          className="section container home-shelf home-trending"
          aria-labelledby="shelf-fast"
        >
          <SectionHead
            id="shelf-fast"
            eyebrow={t.fastEyebrow}
            title={t.fastTitle}
            href="/deals"
            linkLabel={t.fastAll}
          />
          <TrendingRotator
            labelledBy="shelf-fast"
            pages={Array.from({ length: Math.ceil(fast.length / 4) }, (_, i) =>
              fast
                .slice(i * 4, i * 4 + 4)
                .map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    now={now}
                    note={notes.get(p.id)}
                    prefetch={false}
                  />
                )),
            )}
          />
        </section>
      ) : null}

      {/* ------------------------------------------------ laptops by what they're for: the best way in for a laptop buyer, so early on the page */}
      {needsNode}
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
                <Link
                  href={productHref(freshUnit)}
                  className="btn btn-primary"
                  prefetch={false}
                >
                  {t.seeLaptop}
                </Link>
                <Link
                  href="/help/grades"
                  className="text-link on-dark"
                  prefetch={false}
                >
                  {t.howWeGrade} <Icon name="arrow-right" />
                </Link>
              </div>
            </div>
            <div className="home-passport-card">
              <p className="t-small t-muted">
                {t.testedEyebrow(
                  formatDate(freshUnit.unit.passport.testedAt, lang),
                  freshUnit.unit.passport.serialMasked,
                )}
              </p>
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
                    <dd>
                      {t.health(freshUnit.unit.passport.storageHealthPct)}
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt>{t.checks}</dt>
                  <dd>
                    {t.passed(
                      freshUnit.unit.passport.checks.filter((c) => c.passed)
                        .length,
                      freshUnit.unit.passport.checks.length,
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------ the grade ladder, after the test results (outside that section) */}
      {ladderNode}

      {/* ------------------------------------------------ what verified buyers say: only real, published reviews, so it shows once there are some */}
      {reviews.length ? (
        <section className="section container" aria-labelledby="home-reviews">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t.reviewsNote}</p>
              <h2 className="t-h2" id="home-reviews">
                {t.reviewsTitle}
              </h2>
            </div>
            {reviewSummary.count ? (
              <span className="home-reviews-score">
                <Stars value={reviewSummary.average} size={16} />
                <strong>{reviewSummary.average.toFixed(1)}</strong>
                <span>{t.reviewsCount(reviewSummary.count)}</span>
              </span>
            ) : null}
          </div>
          <ul className="home-reviews">
            {reviews.map((r) => (
              <li key={r.id}>
                <Stars value={r.rating} />
                {r.title ? <strong>{r.title}</strong> : null}
                <p>{r.body}</p>
                <span className="t-small t-muted">
                  {r.displayName} · {r.productName}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {brandsNode}
      {deptNode}
      {aisleNodes}
      {bizNode}

      {/* ------------------------------------------------ the questions shoppers ask before buying, answered on the page */}
      <section
        className="section container home-faq"
        aria-labelledby="home-faq"
      >
        <SectionHead
          id="home-faq"
          eyebrow={FAQ_TEXT[lang].eyebrow}
          title={FAQ_TEXT[lang].title}
          href="/help"
          linkLabel={FAQ_TEXT[lang].more}
        />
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
        {/* The buying guides, linked from the home page so shoppers (and search engines) find them. */}
        <nav className="home-guides" aria-labelledby="home-guides">
          <p className="eyebrow" id="home-guides">
            {t.guides}
          </p>
          <ul>
            {GUIDES.map((g) => (
              <li key={g.slug}>
                <Link href={`/guides/${g.slug}`} prefetch={false}>
                  <span className="home-guide-topic">{g.topic}</span>
                  <strong>{g.title}</strong>
                  <Icon name="arrow-right" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <JsonLd data={faqLd(faqs)} />
      </section>
    </>
  );
}
