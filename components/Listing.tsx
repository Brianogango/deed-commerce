import { HomePhoto } from "@/components/HomePhoto";
import type { HomePhoto as HomePhotoType } from "@/lib/home-photos";
import Link from "next/link";

import {
  activeCampaign,
  applyListingQuery,
  brandFacet,
  buildFacets,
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
import { ProductImage } from "./ProductImage";

type Params = Record<string, string | string[] | undefined>;

interface Props {
  /** A scene photo for the page head (department pages), from lib/home-photos.ts. */
  banner?: HomePhotoType;
  title: string;
  subtitle?: string;
  basePath: string;
  /** Every product in scope (the department, brand or deal list). */
  products: Product[];
  params: Params;
  categories?: MenuCategory[];
  hideBrand?: boolean;
  /** What the results are called on the sheet button, e.g. "laptops". */
  noun?: string;
  now: number;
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
export function Listing({ title, subtitle, basePath, products, params, categories = [], hideBrand, noun = "results", now, banner }: Props) {
  const lang = getRequestLang();
  const t = dict(lang).listing;
  const sorts = lang === "sw" ? SORTS_SW : SORTS;
  // One card per renewed model and configuration (oneCardPerModel): counts are of cards, as the grid shows them.
  // Filters still run on every unit, so a card stands for the best unit that matches them.
  const cards = oneCardPerModel(products, now);
  const facets = buildFacets(cards);
  const brands = brandFacet(cards);
  const query = parseListingQuery(params, facets);
  const results = oneCardPerModel(applyListingQuery(products, query, facets, now), now);
  const onSale = products.filter((p) => activeCampaign(p, now));
  const campaign = onSale[0] ? activeCampaign(onSale[0], now) : undefined;

  const href = (key: string, value: string | null, multi = false) => withParam(basePath, params, key, value, multi);
  const priceHref = (min?: number, max?: number) => withParam(basePath, { ...params, min: min ? String(min) : undefined }, "max", max ? String(max) : null);
  const allFacets: Facet[] = hideBrand || brands.values.length < 2 ? facets : [...facets.slice(0, 1), brands, ...facets.slice(1)];
  const selected = (f: Facet, v: string) => (f.id === "brand" ? query.brands.includes(v) : (query.attrs[f.id] ?? []).includes(v));
  const activeCount = Object.keys(params).filter((k) => k !== "sort" && params[k] !== undefined).length;

  // Quick chips (A1.4): deals, price bands that have products, and the two most useful facet values.
  const prices = products.map((p) => currentPrice(p, now));
  const bands = PRICE_BANDS.filter((b) => prices.some((x) => (b.min === undefined || x >= b.min) && (b.max === undefined || x <= b.max)));
  const quickFacets = allFacets
    .filter((f) => f.id !== "condition" && f.id !== "brand")
    .slice(0, 2)
    .map((f) => ({ f, v: [...f.values].sort((a, b) => b.count - a.count)[0]! }));

  const facetLabel = (f: Facet) => t.facetLabels[f.id] ?? f.label;
  const conditionFacet = allFacets.find((f) => f.id === "condition");
  const brandGroup = allFacets.find((f) => f.id === "brand");
  const specFacets = allFacets.filter((f) => f.id !== "condition" && f.id !== "brand");
  // Long lists fold away: these start closed unless one of their values is chosen.
  const CLOSED = new Set(["generation", "screen"]);
  const isActive = (f: Facet) => f.values.some((v) => selected(f, v.value));

  const facetGroup = (f: Facet, variant: "list" | "chips") => {
    // The five most common values stay in view, in the list's own order, plus anything chosen.
    const top = new Set([...f.values].sort((a, b) => b.count - a.count).slice(0, 5).map((v) => v.value));
    const shown = f.values.length > 6 ? f.values.filter((v) => top.has(v.value) || selected(f, v.value)) : f.values;
    const rest = f.values.filter((v) => !shown.includes(v));
    const option = (v: Facet["values"][number]) => <FilterOption key={v.value} variant={variant} href={href(f.id, v.value, true)} checked={selected(f, v.value)} label={v.value} count={v.count} />;
    return (
      <FilterGroup
        key={f.id}
        label={facetLabel(f)}
        open={!CLOSED.has(f.id) || isActive(f)}
        extra={
          f.id === "condition" ? (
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

  const filterGroups = (variant: "list" | "chips") => (
    <div className={`filters filters-${variant}`}>
      <FilterGroup label={t.show} open>
        {campaign ? <FilterOption variant={variant} href={href("sale", query.sale ? null : "1")} checked={query.sale} label={t.onSale} count={onSale.length} /> : null}
        <FilterOption variant={variant} href={href("today", query.collectToday ? null : "1")} checked={query.collectToday} label={t.collectToday} />
        <FilterOption variant={variant} href={href("order", query.orderIn ? null : "1")} checked={query.orderIn} label={t.readyInDays} />
      </FilterGroup>
      {conditionFacet ? facetGroup(conditionFacet, variant) : null}
      {brandGroup ? facetGroup(brandGroup, variant) : null}
      <FilterGroup label={t.price} open>
        <form action={basePath} method="get" className="price-form">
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
        </form>
      </FilterGroup>
      {specFacets.map((f) => facetGroup(f, variant))}
    </div>
  );

  // What is filtered now, each with a link that takes it off (the URL is the state).
  const active: { key: string; label: string; href: string }[] = [
    ...(query.sale ? [{ key: "sale", label: t.onSale, href: href("sale", null) }] : []),
    ...(query.collectToday ? [{ key: "today", label: t.collectToday, href: href("today", null) }] : []),
    ...(query.orderIn ? [{ key: "order", label: t.readyInDays, href: href("order", null) }] : []),
    ...(query.min !== undefined || query.max !== undefined
      ? [{ key: "price", label: t.priceRange(query.min ? formatKes(query.min) : undefined, query.max ? formatKes(query.max) : undefined), href: priceHref() }]
      : []),
    ...query.brands.map((b) => ({ key: `brand-${b}`, label: b, href: href("brand", b, true) })),
    ...Object.entries(query.attrs).flatMap(([id, values]) => values.map((v) => ({ key: `${id}-${v}`, label: v, href: href(id, v, true) }))),
  ];

  return (
    <div className="container listing">
      {campaign ? (
        <div className="campaign-strip">
          <p className="campaign-strip-title">{campaign.campaignName.split(" ").map((w, i) => (i === 0 ? <span key={i}>{w}</span> : <span key={i} className="outline"> {w}</span>))}</p>
          <ul className="campaign-strip-items">
            {onSale.slice(0, 3).map((p) => {
              const c = activeCampaign(p, now)!;
              return (
                <li key={p.id}>
                  <span className="mini-well">
                    <ProductImage product={p} sizes="56px" />
                  </span>
                  <span>
                    <strong>{p.name.split(" — ")[0]}</strong> <span className="badge badge-grade-a mini">−{Math.round(((c.referencePrice - c.dealPrice) / c.referencePrice) * 100)}%</span>
                    <br />
                    <span className="t-small t-muted">
                      {formatKes(c.dealPrice)} · {t.was} {formatKes(c.referencePrice).replace("KES ", "")}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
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

      <div className={`listing-head${banner ? " has-banner" : ""}`}>
        <div className="listing-head-copy">
          <h1 className="t-display listing-title">{title}</h1>
          {subtitle ? <p className="t-body2">{subtitle}</p> : null}
        </div>
        {banner ? (
          <span className="listing-banner" aria-hidden="true">
            <HomePhoto photo={banner} sizes="(max-width: 900px) 100vw, 520px" priority />
          </span>
        ) : null}
        {categories.length > 1 ? (
          <nav className="segmented-links" aria-label={t.category}>
            {/* Counted from the products on this page, so the tabs agree with the list and the subtitle. */}
            <Link href={href("category", null)} className={!query.category ? "is-selected" : ""} scroll={false}>
              {t.all} · {cards.length}
            </Link>
            {categories.map((c) => (
              <Link key={c.slug} href={href("category", c.slug)} className={query.category === c.slug ? "is-selected" : ""} scroll={false}>
                {c.name.replace(/ laptops$/i, "")} · {cards.filter((p) => p.categorySlug === c.slug).length}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>

      <div className="listing-bar">
        <div className="chips chips-scroll">
          <FilterSheet
            label={activeCount ? t.filtersN(activeCount) : t.filters}
            t={t.sheet}
            count={results.length}
            noun={lang === "sw" ? "results" : noun}
            clearHref={basePath}
            icon={<Icon name="sliders" />}
            closeIcon={<Icon name="xmark" />}
          >
            {filterGroups("chips")}
          </FilterSheet>
          {campaign ? (
            <QuickChip href={href("sale", query.sale ? null : "1")} on={query.sale} dark>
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
          {quickFacets.map(({ f, v }) => (
            <QuickChip key={f.id} href={href(f.id, v.value, true)} on={selected(f, v.value)}>
              {v.value}
            </QuickChip>
          ))}
          <QuickChip href={href("today", query.collectToday ? null : "1")} on={query.collectToday}>
            {t.collectToday}
          </QuickChip>
        </div>
        <details className="sort">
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
              <Link href={withParam(basePath, { category: params.category, sort: params.sort }, "q", null)} className="active-filters-clear" scroll={false}>
                {t.sheet.clearAll}
              </Link>
            </div>
          ) : null}
          {results.length ? (
            <ProductGrid products={results} now={now} />
          ) : (
            <div className="state">
              <div className="state-mark">
                <Icon name="magnifying-glass" />
              </div>
              <h2 className="t-h3">{t.nothing}</h2>
              <p>{t.nothingText}</p>
              <Link href={basePath} className="btn btn-secondary">
                {t.clearFilters}
              </Link>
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
        {extra}
        <Icon name="chevron-down" />
      </summary>
      <div className="filter-group-body" role="group" aria-label={label}>
        {children}
      </div>
    </details>
  );
}

function FilterOption({ variant, href, checked, label, count }: { variant: "list" | "chips"; href: string; checked: boolean; label: string; count?: number }) {
  if (variant === "chips") {
    return (
      <Link href={href} className={`chip chip-sm${checked ? " is-selected" : ""}`} role="checkbox" aria-checked={checked} scroll={false}>
        {label}
        {count !== undefined ? <span className="chip-num">{count}</span> : null}
      </Link>
    );
  }
  return (
    <Link href={href} className="filter-link" role="checkbox" aria-checked={checked} scroll={false}>
      <span className="box" aria-hidden="true">
        {checked ? <Icon name="check" /> : null}
      </span>
      <span className="label">{label}</span>
      {count !== undefined ? <span className="count">{count}</span> : null}
    </Link>
  );
}

function QuickChip({ href, on, dark, children }: { href: string; on: boolean; dark?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={`chip${on ? " is-selected" : ""}${dark && !on ? " chip-dark" : ""}`} aria-pressed={on} scroll={false}>
      {children}
      {on ? <Icon name="xmark" /> : null}
    </Link>
  );
}
