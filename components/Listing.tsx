import { HomePhoto } from "@/components/HomePhoto";
import type { HomePhoto as HomePhotoType } from "@/lib/home-photos";
import Link from "next/link";

import {
  activeCampaign,
  applyListingQuery,
  brandFacet,
  buildFacets,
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
import { dict } from "@/lib/i18n";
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
  const facets = buildFacets(products);
  const brands = brandFacet(products);
  const query = parseListingQuery(params, facets);
  const results = applyListingQuery(products, query, facets, now);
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

  const filterGroups = (variant: "list" | "chips") => (
    <div className={`filters filters-${variant}`}>
      {campaign ? (
        <fieldset className="filter-group">
          <legend>{t.deals}</legend>
          <FilterOption variant={variant} href={href("sale", query.sale ? null : "1")} checked={query.sale} label={t.onSale} count={onSale.length} />
        </fieldset>
      ) : null}
      <fieldset className="filter-group">
        <legend>{t.availability}</legend>
        <FilterOption variant={variant} href={href("today", query.collectToday ? null : "1")} checked={query.collectToday} label={t.collectToday} />
      </fieldset>
      {allFacets.map((f) => (
        <fieldset key={f.id} className="filter-group">
          <legend>
            {f.label}
            {f.id === "condition" ? (
              <Link href="/help/grades" className="filter-guide">
                {t.guide}
              </Link>
            ) : null}
          </legend>
          {f.values.map((v) => (
            <FilterOption key={v.value} variant={variant} href={href(f.id, v.value, true)} checked={selected(f, v.value)} label={v.value} count={v.count} />
          ))}
        </fieldset>
      ))}
      <fieldset className="filter-group">
        <legend>{t.price}</legend>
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
      </fieldset>
    </div>
  );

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
              {t.all} · {products.length}
            </Link>
            {categories.map((c) => (
              <Link key={c.slug} href={href("category", c.slug)} className={query.category === c.slug ? "is-selected" : ""} scroll={false}>
                {c.name.replace(/ laptops$/i, "")} · {products.filter((p) => p.categorySlug === c.slug).length}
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
      <JsonLd data={itemListLd(results.slice(0, 30))} />
    </div>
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
