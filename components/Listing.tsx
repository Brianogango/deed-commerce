import { getLiveCampaigns } from "@/lib/erp/client";
import { dealShowsIn } from "@/lib/catalog";
import { CARDS_AT_ONCE, cardsToShow } from "@/lib/catalog";
import { HomePhoto } from "@/components/HomePhoto";
import type { HomePhoto as HomePhotoType } from "@/lib/home-photos";
import Link from "next/link";
import Form from "next/form";
import { CloseMenusOnPick } from "@/components/CloseMenusOnPick";

import {
  activeCampaign,
  availability,
  applyListingQuery,
  brandFacet,
  buildFacets,
  liveCounts,
  oneCardPerModel,
  currentPrice,
  type Facet,
  parseListingQuery,
  SORTS,
  SORTS_SW,
  type SortKey,
  withParam,
} from "@/lib/catalog";
import type { MenuCategory, Product } from "@/lib/erp/types";
import { formatKes, formatTimeLeft } from "@/lib/format";
import { dict, localePath } from "@/lib/i18n";
import { getRequestLang } from "@/lib/i18n/request";
import { itemListLd } from "@/lib/structured-data";

import { FilterSheet } from "./FilterSheet";
import { Icon } from "./Icon";
import { JsonLd } from "./JsonLd";
import { ProductGrid } from "./ProductCard";

type Params = Record<string, string | string[] | undefined>;

interface Props {
  /** A scene photo for the page head (department pages), from lib/home-photos.ts. */
  banner?: HomePhotoType;
  title: string;
  subtitle?: string;
  /** The subtitle with what is showing now (cards shown, of them ready today), so it follows the filters. */
  subtitleFor?: (shown: number, ready: number) => string;
  basePath: string;
  /** Every product in scope (the department, brand or deal list). */
  products: Product[];
  params: Params;
  categories?: MenuCategory[];
  hideBrand?: boolean;
  /** What the results are called on the sheet button, e.g. "laptops". */
  noun?: string;
  now: number;
  /** Search results: already ranked, so "Best match" keeps their order; the page draws its own head. */
  ranked?: boolean;
  /** Replaces the title block (search draws "“query”" and what it understood). */
  head?: React.ReactNode;
  /** Shown instead of the usual "Nothing matches" when the list is empty before any filter. */
  empty?: React.ReactNode;
  /** URL parameters that stay when filters are cleared (search keeps "q"). */
  keep?: string[];
}

const PRICE_BANDS = [
  { i: 0, min: undefined, max: 25000 },
  { i: 1, min: 25000, max: 40000 },
  { i: 2, min: 40000, max: 60000 },
  { i: 3, min: 60000, max: undefined },
];

/**
 * Category listing (A1.4, A1.5). Filters come from the attributes this list's
 * products carry and write to the URL, so a filtered list can be shared and
 * bookmarked. Desktop has a sidebar; phones get the same filters in a sheet.
 */
export async function Listing({ title, subtitle, basePath, products, params, categories = [], hideBrand, noun = "results", now, banner, ranked, head, empty, keep = [], subtitleFor }: Props) {
  const lang = getRequestLang();
  const t = dict(lang).listing;
  const sorts = { ...(lang === "sw" ? SORTS_SW : SORTS), ...(ranked ? { best: t.bestMatch } : {}) };
  // One card per renewed model and configuration (oneCardPerModel): counts are of cards, as the grid shows them.
  // Filters still run on every unit, so a card stands for the best unit that matches them.
  const cards = oneCardPerModel(products, now);
  const facets = buildFacets(products);
  const brands = brandFacet(cards);
  // Sold-out cards are hidden by default on search too, as on category pages (a list of what can't be bought
  // read as an empty shop); "Show N sold out" brings them back, and a search where everything is sold out shows them anyway.
  const asked = parseListingQuery(params, [...facets, brands], false);
  const askedResults = oneCardPerModel(applyListingQuery(products, asked, facets, now, ranked), now);
  // Everything here is sold out (and no filter was set): show it, with Notify me on each card, rather than an empty page.
  const onlySoldOut = !askedResults.length && !asked.soldOut && params.sold === undefined && products.length > 0 && Object.keys(params).every((k) => k === "sort" || k === "category" || k === "show" || keep.includes(k));
  const query = onlySoldOut ? { ...asked, soldOut: true } : asked;
  const results = onlySoldOut ? oneCardPerModel(applyListingQuery(products, query, facets, now, ranked), now) : askedResults;
  // Counts follow the filters: each says what ticking that option would give, and options that would give nothing are hidden.
  const live = liveCounts(products, query, hideBrand || brands.values.length < 2 ? facets : [...facets, brands], now);
  const showing = cardsToShow(params.show, results.length);
  const discounted = results.filter((p) => activeCampaign(p, now));
  const campaigns = discounted.length ? await getLiveCampaigns(now) : [];
  const onSale = discounted.filter((p) => dealShowsIn(p, campaigns, "category_strip", now));
  const campaign = onSale[0] ? activeCampaign(onSale[0], now) : undefined;

  const href = (key: string, value: string | null, multi = false) => withParam(basePath, params, key, value, multi);
  const priceHref = (min?: number, max?: number) => withParam(basePath, { ...params, min: min ? String(min) : undefined }, "max", max ? String(max) : null);
  const liveBrand = live.facets.find((f) => f.id === "brand");
  const liveSpecs = live.facets.filter((f) => f.id !== "brand");
  // Brand sits after condition, grade and battery: what kind of laptop first, then whose.
  const firstSpec = liveSpecs.findIndex((f) => !["kind", "condition", "grade", "battery"].includes(f.id));
  const allFacets: Facet[] = liveBrand
    ? [...liveSpecs.slice(0, firstSpec < 0 ? liveSpecs.length : firstSpec), liveBrand, ...liveSpecs.slice(firstSpec < 0 ? liveSpecs.length : firstSpec)]
    : liveSpecs;
  const selected = (f: Facet, v: string) => (f.id === "brand" ? query.brands.includes(v) : (query.attrs[f.id] ?? []).includes(v));
  const activeCount = Object.keys(params).filter((k) => k !== "sort" && !keep.includes(k) && params[k] !== undefined).length;
  const clearHref = withParam(basePath, Object.fromEntries(keep.map((k) => [k, params[k]])), "sort", (params.sort as string | undefined) ?? null);

  // Quick chips (A1.4): deals, price bands that have products, and the two most useful facet values.
  const prices = products.map((p) => currentPrice(p, now));
  const bands = PRICE_BANDS.filter((b) => prices.some((x) => (b.min === undefined || x >= b.min) && (b.max === undefined || x <= b.max)));
  const quickFacets = allFacets
    .filter((f) => !["kind", "condition", "brand", "grade", "battery"].includes(f.id) && f.values.length)
    .slice(0, 2)
    .map((f) => ({ f, v: [...f.values].sort((a, b) => b.count - a.count)[0]! }));
  // Renewed laptops: "Grade A" is what most buyers filter for first, so it gets a chip of its own.
  const gradeFacet = allFacets.find((f) => f.id === "grade");
  const gradeA = gradeFacet?.values.find((v) => v.value === "Grade A");

  const facetLabel = (f: Facet) => t.facetLabels[f.id] ?? f.label;
  const LEAD = ["kind", "condition", "grade", "battery", "brand"];
  const leadFacets = LEAD.flatMap((id) => allFacets.filter((f) => f.id === id));
  const specFacets = allFacets.filter((f) => !LEAD.includes(f.id));
  // Long lists fold away: these start closed unless one of their values is chosen.
  const CLOSED = new Set(["generation", "screen", "battery"]);
  // Values with an order of their own (sizes, generations, battery) keep it; the rest show the most common first.
  const ORDERED = new Set(["generation", "memory", "storage", "screen", "battery", "condition"]);
  const isActive = (f: Facet) => f.values.some((v) => selected(f, v.value));

  const facetGroup = (f: Facet, variant: "list" | "chips") => {
    // Ordered lists show in order (7th, 8th, 9th … Gen), folding after the first eight; other lists show the
    // six most common first, then the rest A–Z behind "Show all". Anything chosen stays in view.
    let shown: Facet["values"];
    if (ORDERED.has(f.id)) shown = f.values.length > 9 ? f.values.filter((v, i) => i < 8 || selected(f, v.value)) : f.values;
    else if (f.values.length > 7) {
      const top = new Set([...f.values].sort((a, b) => b.count - a.count).slice(0, 6).map((v) => v.value));
      shown = [...f.values].filter((v) => top.has(v.value) || selected(f, v.value)).sort((a, b) => b.count - a.count);
    } else shown = f.values;
    const rest = f.values.filter((v) => !shown.includes(v));
    const option = (v: Facet["values"][number]) => <FilterOption key={v.value} variant={variant} href={href(f.id, v.value, true)} checked={selected(f, v.value)} label={v.value} count={v.count} />;
    return (
      <FilterGroup
        key={f.id}
        label={facetLabel(f)}
        open={!CLOSED.has(f.id) || isActive(f)}
        extra={
          f.id === "condition" || f.id === "grade" ? (
            <Link href="/help/grades" className="filter-guide">
              {t.guide}
            </Link>
          ) : null
        }
      >
        {shown.map(option)}
        {rest.length ? (
          <details className="filter-more">
            <summary>
              <span className="more">{t.moreValues(f.values.length)}</span>
              <span className="less">{t.fewerValues}</span>
              <Icon name="chevron-down" />
            </summary>
            {rest.map(option)}
          </details>
        ) : null}
      </FilterGroup>
    );
  };

  // The types of item in this list (lib/kinds.ts), most first, over the list on a department's page.
  const kindFacet = allFacets.find((f) => f.id === "kind");
  const tabKinds = categories.length && kindFacet ? [...kindFacet.values].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)) : [];
  // Tabs over the list: only categories with something in them (or the one picked), like the filter sheet.
  const tabCategories = categories.filter((c) => (live.categories[c.slug] ?? 0) > 0 || query.category === c.slug);

  // Category: the department's ERP categories as one-pick options with live counts, so the sidebar
  // can narrow a department as well as the tabs above the list do.
  const categoryGroup = (variant: "list" | "chips") =>
    categories.length > 1 ? (
      <FilterGroup label={t.category} open>
        <FilterOption variant={variant} href={href("category", null)} checked={!query.category} label={t.all} count={Object.values(live.categories).reduce((a, b) => a + b, 0)} radio />
        {categories
          .filter((c) => (live.categories[c.slug] ?? 0) > 0 || query.category === c.slug)
          .map((c) => (
            <FilterOption key={c.slug} variant={variant} href={href("category", query.category === c.slug ? null : c.slug)} checked={query.category === c.slug} label={c.name} count={live.categories[c.slug] ?? 0} radio />
          ))}
      </FilterGroup>
    ) : null;

  const filterGroups = (variant: "list" | "chips") => (
    <div className={`filters filters-${variant}`}>
      {categoryGroup(variant)}
      <FilterGroup label={t.show} open>
        {campaign && (live.sale || query.sale) ? <FilterOption variant={variant} href={href("sale", query.sale ? null : "1")} checked={query.sale} label={t.onSale} count={live.sale} /> : null}
        {live.collectToday || query.collectToday ? (
          <FilterOption variant={variant} href={href("today", query.collectToday ? null : "1")} checked={query.collectToday} label={t.collectToday} count={live.collectToday} />
        ) : null}
        {live.orderIn || query.orderIn ? <FilterOption variant={variant} href={href("order", query.orderIn ? null : "1")} checked={query.orderIn} label={t.readyInDays} count={live.orderIn} /> : null}
        {(live.soldOut || query.soldOut) && !onlySoldOut ? (
          <FilterOption variant={variant} href={href("sold", query.soldOut ? null : "1")} checked={query.soldOut} label={t.showSoldOut} count={query.soldOut ? undefined : live.soldOut} />
        ) : null}
      </FilterGroup>
      {leadFacets.map((f) => facetGroup(f, variant))}
      <FilterGroup label={t.price} open>
        {bands.map((b) => {
          const on = query.min === b.min && query.max === b.max;
          return <FilterOption key={b.i} variant={variant} href={on ? priceHref() : priceHref(b.min, b.max)} checked={on} label={t.bands[b.i]!} radio />;
        })}
        <Form action={basePath} className="price-form" scroll={false}>
          {Object.entries(params).flatMap(([k, v]) =>
            k === "min" || k === "max" || v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />),
          )}
          <label>
            <span>{t.from}</span>
            <input name="min" inputMode="numeric" defaultValue={query.min ?? ""} placeholder="0" />
          </label>
          <label>
            <span>{t.to}</span>
            <input name="max" inputMode="numeric" defaultValue={query.max ?? ""} placeholder={t.any} />
          </label>
          <button type="submit" className="btn btn-outline btn-sm">
            {t.applyPrice}
          </button>
        </Form>
      </FilterGroup>
      {specFacets.map((f) => facetGroup(f, variant))}
    </div>
  );

  // What is filtered now, each with a link that takes it off (the URL is the state).
  const active: { key: string; label: string; href: string }[] = [
    ...(query.sale ? [{ key: "sale", label: t.onSale, href: href("sale", null) }] : []),
    ...(query.collectToday ? [{ key: "today", label: t.collectToday, href: href("today", null) }] : []),
    ...(query.orderIn ? [{ key: "order", label: t.readyInDays, href: href("order", null) }] : []),
    ...(query.soldOut && !onlySoldOut ? [{ key: "sold", label: t.withSoldOut, href: href("sold", null) }] : []),
    ...(query.min !== undefined || query.max !== undefined
      ? [{ key: "price", label: t.priceRange(query.min ? formatKes(query.min) : undefined, query.max ? formatKes(query.max) : undefined), href: priceHref() }]
      : []),
    ...query.brands.map((b) => ({ key: `brand-${b}`, label: brands.values.find((v) => v.value.toLowerCase() === b.toLowerCase())?.value ?? b, href: href("brand", b, true) })),
    ...Object.entries(query.attrs).flatMap(([id, values]) => values.map((v) => ({ key: `${id}-${v}`, label: v, href: href(id, v, true) }))),
  ];

  return (
    <div className="container listing">
      {campaign && !ranked ? (
        <div className="campaign-strip">
          <p className="campaign-strip-title">{campaign.campaignName.split(" ").map((w, i) => (i === 0 ? <span key={i}>{w}</span> : <span key={i} className="outline"> {w}</span>))}</p>
          <div className="campaign-strip-cta">
            <span className="t-small">
              {t.endsIn} <strong>{formatTimeLeft(campaign.endsAt, now, lang)}</strong>
            </span>
            <Link href={href("sale", query.sale ? null : "1")} className="btn btn-primary" scroll={false}>
              {query.sale ? t.showAll : t.showDeals}
            </Link>
          </div>
        </div>
      ) : null}

      <div className={`listing-head${banner ? " has-banner" : ""}${head ? " is-custom" : ""}`}>
        {head ?? (
          <div className="listing-head-copy">
            <h1 className="t-display listing-title">{title}</h1>
            {/* The banner counts the whole department: the "N results" line under it follows the filters, so
                a tight filter never makes the banner claim the shop has no laptops. */}
            {subtitleFor ? (
              <p className="t-body2">{(() => { const cards = oneCardPerModel(products.filter((p) => availability(p).orderable), now); return subtitleFor(cards.length, cards.filter((p) => availability(p).collectToday).length); })()}</p>
            ) : subtitle ? (
              <p className="t-body2">{subtitle}</p>
            ) : null}
          </div>
        )}
        {banner ? (
          <span className="listing-banner" aria-hidden="true">
            <HomePhoto photo={banner} sizes="(max-width: 900px) 100vw, 520px" priority />
          </span>
        ) : null}
        {tabCategories.length > 1 ? (
          <nav className="segmented-links" aria-label={t.category}>
            {/* Counted from the products on this page, so the tabs agree with the list and the subtitle. */}
            <Link href={href("category", null)} className={!query.category ? "is-selected" : ""} scroll={false}>
              {t.all} · {Object.values(live.categories).reduce((a, b) => a + b, 0)}
            </Link>
            {tabCategories.map((c) => (
              <Link key={c.slug} href={href("category", c.slug)} className={query.category === c.slug ? "is-selected" : ""} scroll={false}>
                {c.name.replace(/ laptops$/i, "")} · {live.categories[c.slug] ?? 0}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
      {tabKinds.length > 1 ? (
        <nav className="chips chips-scroll kind-chips" aria-label={t.facetLabels.kind}>
          {tabKinds.map((v) => (
            <Link key={v.value} href={href("kind", selected(kindFacet!, v.value) ? null : v.value)} className={`chip${selected(kindFacet!, v.value) ? " is-selected" : ""}`} aria-current={selected(kindFacet!, v.value) ? "true" : undefined} scroll={false}>
              {v.value} <span className="chip-count">{v.count}</span>
            </Link>
          ))}
        </nav>
      ) : null}

      <div className="listing-bar">
        <div className="chips chips-scroll">
          <FilterSheet
            label={activeCount ? t.filtersN(activeCount) : t.filters}
            t={t.sheet}
            count={results.length}
            noun={lang === "sw" ? "results" : noun}
            clearHref={clearHref}
            icon={<Icon name="sliders" />}
            closeIcon={<Icon name="xmark" />}
          >
            {filterGroups("chips")}
          </FilterSheet>
          {campaign ? (
            <QuickChip href={href("sale", query.sale ? null : "1")} on={query.sale} sale>
              {t.onSale} <span className="chip-count">{onSale.length}</span>
            </QuickChip>
          ) : null}
          {bands.map((b) => {
            const on = query.min === b.min && query.max === b.max;
            return (
              <QuickChip key={b.i} href={on ? priceHref() : priceHref(b.min, b.max)} on={on}>
                {t.bands[b.i]}
              </QuickChip>
            );
          })}
          {gradeFacet && gradeA ? (
            <QuickChip href={href("grade", gradeA.value, true)} on={selected(gradeFacet, gradeA.value)}>
              {gradeA.value}
            </QuickChip>
          ) : null}
          {quickFacets.map(({ f, v }) => (
            <QuickChip key={f.id} href={href(f.id, v.value, true)} on={selected(f, v.value)}>
              {v.value}
            </QuickChip>
          ))}
          <QuickChip href={href("today", query.collectToday ? null : "1")} on={query.collectToday}>
            {t.collectToday}
          </QuickChip>
        </div>
        <CloseMenusOnPick />
        <details className="sort" data-autoclose="">
          <summary>
            {t.sortBy} <strong>{sorts[query.sort]}</strong> <Icon name="chevron-down" />
          </summary>
          <ul>
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <li key={k}>
                <Link href={href("sort", k === "best" ? null : k)} aria-current={k === query.sort ? "true" : undefined} scroll={false}>
                  {sorts[k]}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </div>

      <div className="listing-body">
        <aside className="filters-desktop" aria-label={t.filters}>
          {filterGroups("list")}
        </aside>
        <div>
          <p className="visually-hidden" role="status">
            {t.results(results.length)}
          </p>
          {active.length ? (
            <div className="active-filters">
              <span className="active-filters-count">{t.results(results.length)}</span>
              {active.map((a) => (
                <Link key={a.key} href={a.href} className="active-filter" aria-label={t.removeFilter(a.label)} scroll={false}>
                  {a.label}
                  <Icon name="xmark" />
                </Link>
              ))}
              <Link href={clearHref} className="active-filters-clear" scroll={false}>
                {t.sheet.clearAll}
              </Link>
            </div>
          ) : null}
          {results.length ? (
            <>
              {onlySoldOut ? (
                <p className="notice notice-info listing-all-sold" role="status">
                  {t.allSoldOut}
                </p>
              ) : null}
              {/* Keeps the heading order h1 → h2 → h3 (product names) for screen readers. */}
              <h2 className="visually-hidden">{lang === "sw" ? "Bidhaa" : "Products"}</h2>
              <ProductGrid products={showing < results.length ? results.slice(0, showing) : results} now={now} />
              {showing < results.length ? (
                <p className="listing-more">
                  <Link className="btn btn-outline" href={href("show", String(showing + CARDS_AT_ONCE))} scroll={false}>
                    {t.showMore(Math.min(CARDS_AT_ONCE, results.length - showing))}
                  </Link>
                  <span className="t-small t-muted">{t.showingOf(showing, results.length)}</span>
                </p>
              ) : null}
              {live.soldOut && !query.soldOut ? (
                <p className="listing-sold-note t-small t-muted">
                  {t.soldOutHidden(live.soldOut)}{" "}
                  <Link href={href("sold", "1")} scroll={false}>
                    {t.showSoldOut}
                  </Link>
                </p>
              ) : null}
            </>
          ) : !products.length && empty ? (
            empty
          ) : (
            <div className="state">
              <div className="state-mark">
                <Icon name="magnifying-glass" />
              </div>
              <h2 className="t-h3">{live.soldOut && !query.soldOut ? t.matchesSoldOut(live.soldOut) : t.nothing}</h2>
              <p>{live.soldOut && !query.soldOut ? t.matchesSoldOutText : t.nothingText}</p>
              <div className="action-row" style={{ gap: 12, justifyContent: "center" }}>
                {live.soldOut && !query.soldOut ? (
                  <Link href={href("sold", "1")} className="btn btn-outline" scroll={false}>
                    {t.showSoldOut}
                  </Link>
                ) : null}
                {active.length || params.category ? (
                  <Link href={clearHref} className="btn btn-outline">{t.clearFilters}</Link>
                ) : (
                  <Link href="/search" className="btn btn-outline">{lang === "sw" ? "Tafuta bidhaa" : "Search all products"}</Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      <JsonLd data={itemListLd(results.slice(0, 30), (path) => localePath(lang, path))} />
    </div>
  );
}

function FilterGroup({ label, open, extra, children }: { label: string; open: boolean; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="filter-group" open={open}>
      <summary>
        <span className="filter-group-label">{label}</span>
        <Icon name="chevron-down" />
      </summary>
      <div className="filter-group-body" role="group" aria-label={label}>
        {/* A link can't sit inside <summary> (it would be a control inside a control). */}
        {extra ? <p className="filter-group-extra">{extra}</p> : null}
        {children}
      </div>
    </details>
  );
}

function FilterOption({ variant, href, checked, label, count, radio }: { variant: "list" | "chips"; href: string; checked: boolean; label: string; count?: number; radio?: boolean }) {
  const role = radio ? "radio" : "checkbox";
  if (variant === "chips") {
    return (
      <Link href={href} className={`chip chip-sm${checked ? " is-selected" : ""}`} role={role} aria-checked={checked} scroll={false}>
        {label}
        {count !== undefined ? <span className="chip-num">{count}</span> : null}
      </Link>
    );
  }
  return (
    <Link href={href} className={`filter-link${radio ? " is-radio" : ""}`} role={role} aria-checked={checked} scroll={false}>
      <span className="box" aria-hidden="true">
        {checked ? <Icon name="check" /> : null}
      </span>
      <span className="label">{label}</span>
      {count !== undefined ? <span className="count">{count}</span> : null}
    </Link>
  );
}

/** `sale`: a red tag dot marks the deals chip without making it look switched on (a filled chip means "on"). */
function QuickChip({ href, on, sale, children }: { href: string; on: boolean; sale?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={`chip${on ? " is-selected" : ""}${sale && !on ? " chip-sale" : ""}`} aria-current={on ? "true" : undefined} scroll={false}>
      {children}
      {on ? <Icon name="xmark" /> : null}
    </Link>
  );
}
