import Link from "next/link";

import {
  activeCampaign,
  applyListingQuery,
  brandFacet,
  buildFacets,
  type Facet,
  parseListingQuery,
  SORTS,
  type SortKey,
  withParam,
} from "@/lib/catalog";
import type { MenuCategory, Product } from "@/lib/erp/types";
import { formatKes, formatTimeLeft } from "@/lib/format";
import { itemListLd } from "@/lib/structured-data";

import { Icon } from "./Icon";
import { JsonLd } from "./JsonLd";
import { ProductGrid } from "./ProductCard";

type Params = Record<string, string | string[] | undefined>;

interface Props {
  title: string;
  subtitle?: string;
  basePath: string;
  /** Every product in scope (the department, brand or deal list). */
  products: Product[];
  params: Params;
  categories?: MenuCategory[];
  hideBrand?: boolean;
  now: number;
}

/**
 * Category listing (A1.4, A1.5). Filters come from the attributes this list's
 * products carry, write to the URL so a filtered list can be shared, and work
 * without JavaScript. On phones the filters fold into a sheet.
 */
export function Listing({ title, subtitle, basePath, products, params, categories = [], hideBrand, now }: Props) {
  const facets = buildFacets(products);
  const brands = brandFacet(products);
  const query = parseListingQuery(params, facets);
  const results = applyListingQuery(products, query, facets, now);
  const onSale = products.filter((p) => activeCampaign(p, now));
  const campaignName = onSale[0] ? activeCampaign(onSale[0], now)!.campaignName : undefined;
  const campaignEnds = onSale[0] ? activeCampaign(onSale[0], now)!.endsAt : undefined;

  const href = (key: string, value: string | null, multi = false) => withParam(basePath, params, key, value, multi);
  const activeFilters = Object.keys(params).filter((k) => k !== "sort" && params[k] !== undefined).length;

  const allFacets: Facet[] = hideBrand || brands.values.length < 2 ? facets : [...facets.slice(0, 1), brands, ...facets.slice(1)];
  const selected = (f: Facet, v: string) => (f.id === "brand" ? query.brands.includes(v) : (query.attrs[f.id] ?? []).includes(v));

  const filters = (
    <div className="filters">
      {campaignName ? (
        <fieldset className="filter-group">
          <legend>Deals</legend>
          <FilterLink href={href("sale", query.sale ? null : "1")} checked={query.sale} label="On sale" count={onSale.length} />
        </fieldset>
      ) : null}
      <fieldset className="filter-group">
        <legend>Availability</legend>
        <FilterLink href={href("today", query.collectToday ? null : "1")} checked={query.collectToday} label="Collect today" />
      </fieldset>
      <fieldset className="filter-group">
        <legend>Price (KES)</legend>
        <form action={basePath} method="get" className="price-form">
          {Object.entries(params).flatMap(([k, v]) =>
            k === "min" || k === "max" || v === undefined
              ? []
              : (Array.isArray(v) ? v : [v]).map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />),
          )}
          <label>
            <span>From</span>
            <input name="min" inputMode="numeric" defaultValue={query.min ?? ""} placeholder="0" />
          </label>
          <label>
            <span>To</span>
            <input name="max" inputMode="numeric" defaultValue={query.max ?? ""} placeholder="Any" />
          </label>
          <button type="submit" className="btn btn-outline btn-sm">
            Apply
          </button>
        </form>
      </fieldset>
      {allFacets.map((f) => (
        <fieldset key={f.id} className="filter-group">
          <legend>
            {f.label}
            {f.id === "condition" ? (
              <Link href="/help/grades" className="filter-guide">
                Guide
              </Link>
            ) : null}
          </legend>
          {f.values.map((v) => (
            <FilterLink key={v.value} href={href(f.id, v.value, true)} checked={selected(f, v.value)} label={v.value} count={v.count} />
          ))}
        </fieldset>
      ))}
    </div>
  );

  return (
    <div className="container listing">
      {campaignName && campaignEnds ? (
        <div className="campaign-strip">
          <p>
            <strong>{campaignName}</strong> · {onSale.length} {onSale.length === 1 ? "deal" : "deals"} here · ends in {formatTimeLeft(campaignEnds, now)}
          </p>
          <Link href={href("sale", query.sale ? null : "1")} className="btn btn-primary btn-sm">
            {query.sale ? "Show everything" : "Show deals only"}
          </Link>
        </div>
      ) : null}

      <div className="listing-head">
        <div>
          <h1 className="t-h1">{title}</h1>
          {subtitle ? <p className="t-body2" style={{ marginTop: 6 }}>{subtitle}</p> : null}
        </div>
        {categories.length > 1 ? (
          <div className="segmented-links" role="list">
            <Link role="listitem" href={href("category", null)} className={!query.category ? "is-selected" : ""}>
              All
            </Link>
            {categories.map((c) => (
              <Link key={c.slug} role="listitem" href={href("category", c.slug)} className={query.category === c.slug ? "is-selected" : ""}>
                {c.name} · {c.count}
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className="listing-bar">
        <div className="chips chips-scroll">
          {query.sale ? <ActiveChip href={href("sale", null)} label="On sale" /> : null}
          {query.collectToday ? <ActiveChip href={href("today", null)} label="Collect today" /> : null}
          {query.min || query.max ? (
            <ActiveChip
              href={withParam(basePath, { ...params, min: undefined }, "max", null)}
              label={`${query.min ? formatKes(query.min) : "KES 0"} – ${query.max ? formatKes(query.max).replace("KES ", "") : "any"}`}
            />
          ) : null}
          {query.brands.map((b) => (
            <ActiveChip key={b} href={href("brand", b, true)} label={b} />
          ))}
          {Object.entries(query.attrs).flatMap(([id, values]) => values.map((v) => <ActiveChip key={`${id}-${v}`} href={href(id, v, true)} label={v} />))}
        </div>
        <details className="sort">
          <summary>
            Sort by <strong>{SORTS[query.sort]}</strong> <Icon name="chevron-down" />
          </summary>
          <ul>
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <li key={k}>
                <Link href={href("sort", k === "best" ? null : k)} aria-current={k === query.sort ? "true" : undefined}>
                  {SORTS[k]}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      </div>

      <div className="listing-body">
        <aside className="filters-desktop" aria-label="Filters">
          {filters}
        </aside>
        <details className="filters-sheet">
          <summary className="btn btn-outline">
            Filters{activeFilters ? ` · ${activeFilters}` : ""} <Icon name="chevron-down" />
          </summary>
          {filters}
        </details>

        <div>
          <p className="t-small t-muted" role="status" style={{ marginBottom: 12 }}>
            {results.length} {results.length === 1 ? "result" : "results"}
          </p>
          {results.length ? (
            <ProductGrid products={results} now={now} />
          ) : (
            <div className="state">
              <div className="state-mark">
                <Icon name="magnifying-glass" />
              </div>
              <h2 className="t-h3">Nothing matches all of those filters</h2>
              <p>Try removing a filter, or ask us on WhatsApp and we&apos;ll tell you what&apos;s coming in.</p>
              <Link href={basePath} className="btn btn-secondary">
                Clear filters
              </Link>
            </div>
          )}
        </div>
      </div>
      <JsonLd data={itemListLd(results.slice(0, 30))} />
    </div>
  );
}

function FilterLink({ href, checked, label, count }: { href: string; checked: boolean; label: string; count?: number }) {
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

function ActiveChip({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="chip is-selected" scroll={false} aria-label={`Remove filter: ${label}`}>
      {label} <Icon name="xmark" />
    </Link>
  );
}
