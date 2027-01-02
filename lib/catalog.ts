import { expressMinutes, expressLabel } from "@/lib/express";
import type { CampaignPrice, Product } from "./erp/types";
import { splitListingId } from "./erp/from-erp";
import { choiceOf, choicesAmong, type ChoiceSet } from "./choices";
import { kindOf } from "./kinds";
import { compareValues, FACET_DEFS, facetLabel, productFacetValues } from "./facets";

/**
 * Display rules for catalogue data. The store never invents a price, a stock
 * level or a grade (§1): everything here only decides how ERP data is shown.
 */

export function activeCampaign(p: Product, now: number = Date.now()): CampaignPrice | undefined {
  const c = p.campaign;
  if (!c || !availability(p).collectToday) return undefined;
  const start = Date.parse(c.startsAt);
  const end = Date.parse(c.endsAt);
  return now >= start && now < end ? c : undefined;
}

/** The price the customer would pay today (the ERP checks it again at payment). */
export function currentPrice(p: Product, now?: number): number {
  return activeCampaign(p, now)?.dealPrice ?? p.price;
}

export function discountPct(c: CampaignPrice): number {
  return Math.round(((c.referencePrice - c.dealPrice) / c.referencePrice) * 100);
}

export function productHref(p: Pick<Product, "mode" | "slug">): string {
  return p.mode === "deed_renewed" ? `/renewed/${p.slug}` : `/p/${p.slug}`;
}

export function totalStock(p: Product): number {
  if (p.mode === "deed_renewed") return p.unit?.available ? 1 : 0;
  return p.stock.reduce((n, s) => n + s.quantity, 0);
}

/** success: collect now · warning: last few, act now · info: ordered in, on its way · muted: not for sale. */
export type AvailabilityTone = "success" | "warning" | "info" | "muted" | "error";

export interface Availability {
  /** Full line for product pages (§14.4 availability line). */
  label: string;
  /** Short line for cards and lists. */
  short: string;
  tone: AvailabilityTone;
  /**
   * Deed holds it now. Which day it can be collected depends on the shops' hours, so `label` and `short`
   * say only "In stock"; components/CollectWhen.tsx adds "Collect today / Monday" where the customer looks.
   */
  collectToday: boolean;
  /** Dispatchable without a stock check, with pickup still arranged separately. */
  supplierReady?: boolean;
  /** Can be ordered at all (from Deed's stock, or ordered in). */
  orderable: boolean;
  /** No price to show: "Ask for a price" (an item normally ordered in that has no current price or stock). */
  askForPrice?: boolean;
}

const LOW_STOCK = 3;

type L = "en" | "sw";
const AV = {
  en: {
    inStock: "In stock at Deed",
    collectToday: "In stock",
    sold: "Sold · this unit has found a home",
    soldShort: "Sold out",
    onlyLeft: (n: number) => `In stock at Deed · Only ${n} left`,
    collectTodayN: (n: number) => `In stock · ${n}`,
    orderIn: (d: string) => `Ready in ${d} working day${d === "1" ? "" : "s"}`,
    orderInShort: (d: string) => `Ready in ${d} day${d === "1" ? "" : "s"}`,
    ask: "Ask for a price",
    askShort: "Ask for a price",
    out: "Sold out",
  },
  sw: {
    inStock: "Ipo kwa Deed",
    collectToday: "Ipo",
    sold: "Imeuzwa · kifaa hiki kimepata mwenyewe",
    soldShort: "Imeisha",
    onlyLeft: (n: number) => `Ipo kwa Deed · Zimebaki ${n} tu`,
    collectTodayN: (n: number) => `Ipo · ${n}`,
    orderIn: (d: string) => `Tayari baada ya siku ${d} za kazi`,
    orderInShort: (d: string) => `Tayari baada ya siku ${d}`,
    ask: "Uliza bei",
    askShort: "Uliza bei",
    out: "Imeisha",
  },
};

export function availability(p: Product, lang: L = "en"): Availability {
  const t = AV[lang];
  if (p.mode === "deed_renewed") {
    if (p.unit?.available) {
      return { label: t.inStock, short: t.collectToday, tone: "success", collectToday: true, orderable: true };
    }
    return { label: t.sold, short: t.soldShort, tone: "muted", collectToday: false, orderable: false };
  }

  const qty = totalStock(p);
  if (p.mode === "new_stocked" && qty > 0) {
    if (qty <= LOW_STOCK) {
      // "Only 2 left" is said once, on the product page. On cards, where dozens show at once, scarcity on
      // every other card stops being believed and reads as pressure: the card says when it can be collected.
      return { label: t.onlyLeft(qty), short: t.collectToday, tone: "warning", collectToday: true, orderable: true };
    }
    return { label: t.inStock, short: t.collectTodayN(qty), tone: "success", collectToday: true, orderable: true };
  }

  // Ordered in: a ready date, never "In stock" and never where it comes from (A1.4).
  const v = p.vendorOption;
  if (v?.orderable && v.maxQty !== 0) {
    const minutes = expressMinutes(v);
    if (minutes && v.readyToShip === true && (v.maxQty ?? 0) > 0) {
      const short = lang === "sw" ? "Tayari kutumwa" : "In stock for delivery";
      const label = lang === "sw"
        ? `${short} · Tunaweza kukuletea Nairobi CBD kwa dakika ${minutes} tu wakati wa saa za kazi.`
        : `${short} · Nairobi CBD delivery in as little as ${minutes} minutes during shop hours.`;
      return { short, label, tone: "success", supplierReady: true, collectToday: false, orderable: true };
    }
    if (minutes) return { ...expressLabel(lang, minutes), tone: "info", collectToday: false, orderable: true };
    const d = readyRange(v);
    return { label: t.orderIn(d), short: t.orderInShort(d), tone: "info", collectToday: false, orderable: true };
  }
  if (v && (!v.orderable || v.maxQty === 0)) {
    // No current vendor price or stock: no price is shown (§4).
    return { label: t.ask, short: t.askShort, tone: "muted", collectToday: false, orderable: false, askForPrice: true };
  }
  return { label: t.out, short: t.out, tone: "muted", collectToday: false, orderable: false };
}

const readyRange = (v: { leadTimeDaysMin: number; leadTimeDaysMax: number }) => (v.leadTimeDaysMin === v.leadTimeDaysMax ? `${v.leadTimeDaysMax}` : `${v.leadTimeDaysMin}–${v.leadTimeDaysMax}`);

/** At most this many of one item in a cart line. */
export const MAX_LINE_QTY = 10;

/** How many can be ordered in beyond Deed's own stock (0: none). */
export function orderInQty(p: Product): number {
  const v = p.vendorOption;
  if (p.mode === "deed_renewed" || !v?.orderable) return 0;
  return v.maxQty === null || v.maxQty === undefined ? MAX_LINE_QTY : Math.max(0, v.maxQty);
}

/** The most one cart line can hold: Deed's stock, then what can be ordered in. */
export function maxOrderable(p: Product): number {
  if (p.unit) return p.unit.available ? 1 : 0;
  return Math.min(MAX_LINE_QTY, (p.mode === "new_stocked" ? totalStock(p) : 0) + orderInQty(p));
}

/** What `qty` costs: Deed's own stock first at today's price, the rest ordered in at the ordered-in price (as the ERP holds it). */
export function priceForQuantity(p: Product, qty: number, now?: number): number {
  const own = p.mode === "new_stocked" ? Math.min(totalStock(p), qty) : 0;
  const rest = qty - own;
  return own * currentPrice(p, now) + rest * (p.vendorOption?.orderable ? p.vendorOption.price : currentPrice(p, now));
}

/** Working days for sourced units. Zero means check express availability. Null means shop stock. */
export function readyInDays(p: Product, qty: number): { min: number; max: number } | null {
  const own = p.mode === "new_stocked" ? totalStock(p) : 0;
  if (qty <= own || !p.vendorOption?.orderable) return null;
  if (expressMinutes(p.vendorOption)) return { min: 0, max: 0 };
  return { min: p.vendorOption.leadTimeDaysMin, max: p.vendorOption.leadTimeDaysMax };
}

export function isRenewed(p: Product): boolean {
  return p.mode === "deed_renewed";
}

export function conditionLabel(p: Product, lang: L = "en"): string {
  switch (p.mode) {
    case "deed_renewed":
      return lang === "sw" ? "Iliyopimwa upya" : "Renewed";
    case "new_stocked":
    case "new_vendor":
      return lang === "sw" ? "Mpya" : "New";
    case "vendor_refurbished":
      return lang === "sw" ? "Imerekebishwa" : "Refurbished";
  }
}

export interface CampaignSummary {
  id: string;
  name: string;
  endsAt: string;
  maxPct: number;
  /** The biggest saving in KES: under 10% off it reads better than the percentage. */
  maxSave?: number;
  count: number;
  brands: string[];
}

type CampaignTarget = { id: string; placements: string[]; productIds?: string[] };

export function campaignTargets(p: Product, campaigns: CampaignTarget[], now?: number): boolean {
  const c = activeCampaign(p, now);
  if (!c) return false;
  // A department-specific event must not headline a different department even
  // if a product was inadvertently assigned to it. Mixed events remain valid.
  const departments = c.campaignName.toLowerCase().match(/\b(?:printer|laptop|desktop|monitor|networking|software)s?\b/g);
  if (departments && !departments.some((word) => p.departmentSlug.split("-").some((slug) => slug.replace(/s$/, "") === word.replace(/s$/, "")))) return false;
  const meta = campaigns.find((x) => x.id === c.campaignId);
  if (!meta) return campaigns.length === 0;
  return !meta.productIds?.length || meta.productIds.includes(splitListingId(p.id).productId);
}

/** The live campaign across the catalogue, for the top bar, banner and deals page. */
export function liveCampaign(products: Product[], now?: number): CampaignSummary | undefined {
  const byId = new Map<string, CampaignSummary>();
  for (const p of products) {
    const c = activeCampaign(p, now);
    if (!c) continue;
    const s = byId.get(c.campaignId) ?? { id: c.campaignId, name: c.campaignName, endsAt: c.endsAt, maxPct: 0, maxSave: 0, count: 0, brands: [] };
    s.count += 1;
    s.maxPct = Math.max(s.maxPct, discountPct(c));
    s.maxSave = Math.max(s.maxSave ?? 0, c.referencePrice - currentPrice(p, now));
    if (!s.brands.includes(p.brand)) s.brands.push(p.brand);
    if (c.endsAt < s.endsAt) s.endsAt = c.endsAt;
    byId.set(c.campaignId, s);
  }
  return [...byId.values()].sort((a, b) => b.count - a.count)[0];
}

/** Where the ERP lets a campaign show: home_banner · top_bar · deals_row · category_strip. */
export type CampaignSpot = "home_banner" | "top_bar" | "deals_row" | "category_strip";

/**
 * True when a product's live deal may show in one spot. The ERP sets each campaign's spots;
 * a campaign it doesn't list (the sample catalogue) shows everywhere.
 */
export function dealShowsIn(p: Product, campaigns: CampaignTarget[], spot: CampaignSpot, now?: number): boolean {
  const c = activeCampaign(p, now);
  if (!c) return false;
  return campaignTargets(p, campaigns, now) && (!campaigns.length || !!campaigns.find((x) => x.id === c.campaignId)?.placements.includes(spot));
}

/** The live campaign for one spot, from the products whose deals may show there. */
export function campaignIn(products: Product[], campaigns: CampaignTarget[], spot: CampaignSpot, now?: number) {
  return liveCampaign(products.filter((p) => dealShowsIn(p, campaigns, spot, now)), now);
}

// ---------------------------------------------------------------- listing filters

export const SORTS = {
  best: "Best value",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  newest: "Newest",
} as const;
export const SORTS_SW: Record<keyof typeof SORTS, string> = {
  best: "Thamani bora",
  "price-asc": "Bei: chini hadi juu",
  "price-desc": "Bei: juu hadi chini",
  newest: "Mpya zaidi",
};
export type SortKey = keyof typeof SORTS;

export interface Facet {
  /** URL parameter name, e.g. "processor" or "print-type". */
  id: string;
  label: string;
  values: { value: string; count: number }[];
}

export interface ListingQuery {
  category?: string;
  sale: boolean;
  collectToday: boolean;
  /** Available to order. With collectToday, both are shown. */
  orderIn: boolean;
  /** Show sold-out items too (they are hidden by default, with a count and a link to show them). */
  soldOut: boolean;
  min?: number;
  max?: number;
  sort: SortKey;
  /** Facet id → selected values. */
  attrs: Record<string, string[]>;
  brands: string[];
}

/** A product's filter values, normalised (lib/facets.ts) and cached per product. */
const facetCache = new WeakMap<Product, Record<string, string>>();
function facetValuesOf(p: Product): Record<string, string> {
  let v = facetCache.get(p);
  if (!v) {
    v = { ...productFacetValues(p.attributes), ...derivedFacetValues(p) };
    facetCache.set(p, v);
  }
  return v;
}

/**
 * Filters the store can read off the listing itself, without an ERP attribute: condition (renewed, new,
 * refurbished), and for tested renewed units their grade and battery health (the passport, §3).
 * An ERP "condition" attribute, when a category carries one, wins.
 */
function derivedFacetValues(p: Product): Record<string, string> {
  const out: Record<string, string> = {};
  const kind = kindOf(p);
  if (kind) out.kind = kind;
  const condition = conditionLabel(p);
  if (condition && !Object.keys(p.attributes).some((k) => k.toLowerCase() === "condition")) out.condition = condition;
  const pp = p.unit?.passport;
  if (pp) {
    out.grade = `Grade ${pp.grade}`;
    out.battery = batteryBand(pp.batteryHealthPct);
  }
  return out;
}

export const BATTERY_BANDS = ["90% or more", "80–89%", "Under 80%"] as const;
export const studentLaptopsHref = "/c/laptops?" + new URLSearchParams([
  ["max", "30000"], ["battery", BATTERY_BANDS[0]], ["battery", BATTERY_BANDS[1]],
]).toString();
export function batteryBand(pct: number): string {
  return pct >= 90 ? BATTERY_BANDS[0] : pct >= 80 ? BATTERY_BANDS[1] : BATTERY_BANDS[2];
}

/** Values that differ only in case or spacing are one value ("6th Gen" and "6th GEN"). */
const valueKey = (v: string) => v.toLowerCase().replace(/\s+/g, " ").trim();

/** Placeholder brands the ERP uses for unbranded stock: never offered as a brand to filter by. */
const NOT_A_BRAND = new Set(["generic", "unbranded", "no brand", "none", "n/a", "na", "other", "others", "oem", "-", "unknown"]);
export const isRealBrand = (b: string) => Boolean(b.trim()) && !NOT_A_BRAND.has(valueKey(b));

/** Sold and gone: not orderable, and not an "Ask for a price" listing either. Hidden from lists unless asked for. */
export function isSoldOut(p: Product): boolean {
  const a = availability(p);
  return !a.orderable && !a.askForPrice;
}

/** Facets come from the attributes the products in this list actually carry (their category's attribute schema). */
export function buildFacets(products: Product[]): Facet[] {
  const byId = new Map<string, Map<string, { value: string; count: number }>>();
  const keyOf = new Map<string, string>();
  for (const p of products) {
    for (const k of Object.keys(p.attributes)) keyOf.set(k.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), k);
    for (const [id, value] of Object.entries(facetValuesOf(p))) {
      const values = byId.get(id) ?? new Map();
      const entry = values.get(valueKey(value)) ?? { value, count: 0 };
      entry.count += 1;
      values.set(valueKey(value), entry);
      byId.set(id, values);
    }
  }

  const facets: (Facet & { rank: number })[] = [];
  for (const [id, values] of byId) {
    if (values.size < 2) continue;
    const def = FACET_DEFS[id];
    facets.push({
      id,
      label: facetLabel(id, keyOf.get(id) ?? id),
      rank: def?.rank ?? 50,
      values: [...values.values()].sort((a, b) => compareValues(def?.sort ?? "alpha", a.value, b.value, def?.order)),
    });
  }
  // The ERP's own condition values may already carry the grade ("Renewed · Grade A"): then no second Grade filter.
  const condition = facets.find((f) => f.id === "condition");
  if (condition?.values.some((v) => /grade/i.test(v.value))) facets.splice(facets.findIndex((f) => f.id === "grade"), facets.some((f) => f.id === "grade") ? 1 : 0);
  // Condition first: it matters most for laptops (A1.4). Then grade, battery, processor, generation, memory, storage, screen.
  return facets.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...f }) => f);
}

export function brandFacet(products: Product[]): Facet {
  // "HP" and "Hp" are one brand: the most common spelling is the one shown. "Generic" is not a brand.
  const counts = new Map<string, { value: string; count: number; spellings: Map<string, number> }>();
  for (const p of products) {
    if (!isRealBrand(p.brand)) continue;
    const e = counts.get(valueKey(p.brand)) ?? { value: p.brand, count: 0, spellings: new Map() };
    e.count += 1;
    e.spellings.set(p.brand, (e.spellings.get(p.brand) ?? 0) + 1);
    e.value = [...e.spellings.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
    counts.set(valueKey(p.brand), e);
  }
  return {
    id: "brand",
    label: "Brand",
    values: [...counts.values()].map(({ value, count }) => ({ value, count })).sort((a, b) => a.value.localeCompare(b.value)),
  };
}

type Params = Record<string, string | string[] | undefined>;

function list(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  return (Array.isArray(v) ? v : [v]).filter(Boolean);
}

function positiveInt(v: string | string[] | undefined): number | undefined {
  const s = list(v)[0];
  if (!s) return undefined;
  const n = Number(s.replace(/[^\d]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

const RESERVED = new Set(["category", "sale", "today", "order", "min", "max", "sort", "brand", "q", "sold"]);

/** `showSoldByDefault`: search shows sold-out matches (after the rest) unless the shopper hides them (sold=0). */
export function parseListingQuery(params: Params, facets: Facet[], showSoldByDefault = false): ListingQuery {
  const attrs: Record<string, string[]> = {};
  for (const f of facets) {
    if (RESERVED.has(f.id)) continue;
    const allowed = new Map(f.values.map((v) => [valueKey(v.value), v.value]));
    const chosen = [...new Set(list(params[f.id]).flatMap((v) => allowed.get(valueKey(v)) ?? []))];
    if (chosen.length) attrs[f.id] = chosen;
  }
  // A collection URL still applies when the only remaining stock is in a single battery band.
  const battery = BATTERY_BANDS.filter((band) => list(params.battery).includes(band));
  if (battery.length) attrs.battery = battery;
  const sort = list(params.sort)[0];
  let min = positiveInt(params.min);
  let max = positiveInt(params.max);
  // "From 60,000 to 30,000" is a slip, not a wish for nothing: read it the right way round.
  if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
  return {
    category: list(params.category)[0],
    sale: list(params.sale)[0] === "1",
    collectToday: list(params.today)[0] === "1",
    orderIn: list(params.order)[0] === "1",
    soldOut: showSoldByDefault ? list(params.sold)[0] !== "0" : list(params.sold)[0] === "1",
    min,
    max,
    sort: sort && sort in SORTS ? (sort as SortKey) : "best",
    attrs,
    brands: list(params.brand),
  };
}

/** Which part of the query to leave out, to count what choosing another value of it would give. */
type Skip = "category" | "sale" | "availability" | "sold" | "price" | "brand" | (string & {});

function matchesQuery(p: Product, q: ListingQuery, now: number | undefined, skip?: Skip): boolean {
  if (skip !== "category" && q.category && p.categorySlug !== q.category) return false;
  if (skip !== "sale" && q.sale && !activeCampaign(p, now)) return false;
  if (skip !== "sold" && !q.soldOut && isSoldOut(p)) return false;
  if (skip !== "availability" && (q.collectToday || q.orderIn)) {
    const a = availability(p);
    const today = a.collectToday;
    const later = a.orderable && !a.collectToday;
    if (!((q.collectToday && today) || (q.orderIn && later))) return false;
  }
  if (skip !== "price") {
    const price = currentPrice(p, now);
    if (q.min !== undefined && price < q.min) return false;
    if (q.max !== undefined && price > q.max) return false;
  }
  if (skip !== "brand" && q.brands.length && !q.brands.some((b) => valueKey(b) === valueKey(p.brand))) return false;
  const own = facetValuesOf(p);
  for (const [id, values] of Object.entries(q.attrs)) {
    if (id === skip) continue;
    const v = own[id];
    if (!v || !values.some((x) => valueKey(x) === valueKey(v))) return false;
  }
  return true;
}

/**
 * Filtered and sorted. With `keepOrder` (search results, already ranked by relevance), "Best value" keeps
 * the given order and only moves what can't be bought to the end.
 */
export function applyListingQuery(products: Product[], q: ListingQuery, facets: Facet[], now?: number, keepOrder = false): Product[] {
  void facets;
  const filtered = products.filter((p) => matchesQuery(p, q, now));
  if (keepOrder && q.sort === "best") return filtered;
  return sortProducts(filtered, q.sort, now);
}

/** Cards (one per model, see oneCardPerModel) among `products` that pass the query, leaving `skip` out, and `extra`. */
function countCards(products: Product[], q: ListingQuery, now: number | undefined, skip: Skip | undefined, extra: (p: Product) => boolean): number {
  const keys = new Set<string>();
  for (const p of products) if (extra(p) && matchesQuery(p, q, now, skip)) keys.add(modelKey(p));
  return keys.size;
}

export interface LiveCounts {
  /** Each facet with the counts the shopper would get by also ticking that value; values that would give nothing are left out (unless chosen). */
  facets: Facet[];
  sale: number;
  collectToday: number;
  orderIn: number;
  /** Sold-out cards hidden by the current filters. */
  soldOut: number;
  /** Cards per category tab, with the other filters applied. */
  categories: Record<string, number>;
}

/**
 * Counts that follow the filters (A1.4): every number next to an option says how many cards the list
 * would show if that option were ticked too, so no combination leads to "Nothing matches". Within one
 * filter the choices add up (Core i5 or Core i7), so a filter's own choices don't shrink its counts.
 */
export function liveCounts(products: Product[], q: ListingQuery, facets: Facet[], now?: number): LiveCounts {
  const chosen = (f: Facet, v: string) => (f.id === "brand" ? q.brands : (q.attrs[f.id] ?? [])).some((x) => valueKey(x) === valueKey(v));
  // One pass per filter, not one per option: the products that pass everything except this filter are
  // found once and sorted into its options. (Counting option by option walked the whole list for each
  // of them, which on a broad search was the largest share of the work of making the page.)
  const cardsBy = (skip: Skip, keyOf: (p: Product) => string | undefined): Map<string, Set<string>> => {
    const groups = new Map<string, Set<string>>();
    for (const p of products) {
      if (!matchesQuery(p, q, now, skip)) continue;
      const key = keyOf(p);
      if (key === undefined) continue;
      const cards = groups.get(key);
      if (cards) cards.add(modelKey(p));
      else groups.set(key, new Set([modelKey(p)]));
    }
    return groups;
  };
  const out = facets.map((f) => {
    const groups = cardsBy(f.id, (p) => valueKey(f.id === "brand" ? p.brand : (facetValuesOf(p)[f.id] ?? "")));
    const values = f.values
      .map((v) => ({ value: v.value, count: groups.get(valueKey(v.value))?.size ?? 0 }))
      .filter((v) => v.count > 0 || chosen(f, v.value));
    return { ...f, values };
  });
  const categories: Record<string, number> = {};
  for (const p of products) categories[p.categorySlug] ??= 0;
  const byCategory = cardsBy("category", (p) => p.categorySlug);
  for (const slug of Object.keys(categories)) categories[slug] = byCategory.get(slug)?.size ?? 0;
  return {
    // A filter stays in view while it still has a value to show, so the shopper sees what is left (16 GB · 1).
    facets: out.filter((f) => f.values.length > 0),
    sale: countCards(products, q, now, "sale", (p) => Boolean(activeCampaign(p, now))),
    collectToday: countCards(products, q, now, "availability", (p) => availability(p).collectToday),
    orderIn: countCards(products, q, now, "availability", (p) => {
      const a = availability(p);
      return a.orderable && !a.collectToday;
    }),
    soldOut: q.soldOut ? 0 : countCards(products, q, now, "sold", isSoldOut),
    categories,
  };
}

/**
 * Cards drawn at once. A broad search or a big department used to draw every match: hundreds of cards, a page
 * close to a megabyte, and the slowest page the server made. The rest is one tap away ("Show 48 more"), and
 * the address keeps how many are showing (?show=96), so Back and a shared link land on the same list.
 */
export const CARDS_AT_ONCE = 48;
const CARDS_AT_MOST = 960;

/** How many cards to draw: the usual 48, or what the address asks for, within what there is. */
export function cardsToShow(asked: string | string[] | undefined, total: number): number {
  const n = Math.floor(Number(Array.isArray(asked) ? asked[0] : asked));
  const wanted = Number.isFinite(n) && n > CARDS_AT_ONCE ? Math.min(n, CARDS_AT_MOST) : CARDS_AT_ONCE;
  return Math.min(total, wanted);
}

export function sortProducts(products: Product[], sort: SortKey, now?: number): Product[] {
  const sellable = (p: Product) => (availability(p).orderable ? 0 : 1);
  const copy = [...products];
  switch (sort) {
    case "price-asc":
      return copy.sort((a, b) => sellable(a) - sellable(b) || currentPrice(a, now) - currentPrice(b, now));
    case "price-desc":
      return copy.sort((a, b) => sellable(a) - sellable(b) || currentPrice(b, now) - currentPrice(a, now));
    case "newest":
      return copy.sort((a, b) => sellable(a) - sellable(b) || b.updatedAt.localeCompare(a.updatedAt));
    case "best":
    default:
      // Sellable first, then deals, then collect-today, then rating.
      return copy.sort(
        (a, b) =>
          sellable(a) - sellable(b) ||
          Number(Boolean(activeCampaign(b, now))) - Number(Boolean(activeCampaign(a, now))) ||
          Number(availability(b).collectToday) - Number(availability(a).collectToday) ||
          (b.rating?.average ?? 0) - (a.rating?.average ?? 0),
      );
  }
}

/** Builds a listing URL with one parameter changed. `null` removes it. */
export function withParam(base: string, params: Params, key: string, value: string | null, multi = false): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) for (const x of list(v)) sp.append(k, x);
  if (multi && value !== null) {
    const current = sp.getAll(key);
    sp.delete(key);
    const next = current.includes(value) ? current.filter((x) => x !== value) : [...current, value];
    for (const x of next) sp.append(key, x);
  } else {
    sp.delete(key);
    if (value !== null) sp.set(key, value);
  }
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}

/**
 * The model a renewed listing belongs to, without its configuration: "HP EliteBook 830 G5 — Core i5,
 * 8 GB, 256 GB" and "Hp EliteBook 830 G5 Non" are both "hp elitebook 830 g5". Processor, memory and
 * storage words, and touch / non-touch, are options of the model, not a different model.
 */
export function baseModelName(name: string): string {
  const head = name.toLowerCase().split(/\s+[—–]\s+|\s+-\s+|,|\(|\|/)[0] ?? "";
  const base = head
    .replace(/\b(?:intel\s*)?(?:core\s*)?i[3579](?:[- ]?\d{4,5}[a-z]{0,2})?\b/g, " ")
    .replace(/\b(?:amd\s*)?ryzen\s*[3579](?:\s*(?:pro\s*)?\d{4}[a-z]{0,2})?\b/g, " ")
    .replace(/\b\d{1,2}\s*(?:st|nd|rd|th)\s*gen(?:eration)?\b/g, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:gb|tb)\b/g, " ")
    .replace(/\b(?:ssd|hdd|nvme|emmc|ram|ddr\d|memory|storage)\b/g, " ")
    .replace(/\b(?:non[- ]?touch(?:screen)?|touch(?:screen)?|non|renewed|refurbished|ex[- ]?uk|used)\b/g, " ")
    .replace(/[^a-z0-9.]+/g, " ")
    .trim();
  return base || name.trim().toLowerCase();
}

/**
 * Renewed units of the same model share a card on lists, whatever their memory, storage or grade:
 * the card opens the model's page, where every unit is listed to pick from. Other items share a card when
 * they differ only by colour or length (lib/choices.ts); anything else stands alone.
 */
export function modelKey(p: Product): string {
  if (p.mode === "deed_renewed") return `renewed|${valueKey(p.brand)}|${p.categorySlug}|${baseModelName(p.name)}`;
  const c = choiceOf(p);
  return c ? `item|${p.mode === "vendor_refurbished" ? "refurbished" : "new"}|${c.key}` : p.id;
}

/** Of two products that are the same choice: the one that can be had soonest, then the cheaper. */
const byItemChoice = (now?: number) => (a: Product, b: Product) =>
  Number(!availability(a).orderable) - Number(!availability(b).orderable) ||
  Number(!availability(a).collectToday) - Number(!availability(b).collectToday) ||
  currentPrice(a, now) - currentPrice(b, now);

/** The colours and lengths a product comes in, itself included, or null when it comes in one only. */
export function choicesFor(product: Product, all: Product[], now?: number): ChoiceSet | null {
  if (!choiceOf(product)) return null;
  const k = modelKey(product);
  const better = byItemChoice(now);
  // The page the customer is on always stands for its own choice.
  return choicesAmong(all.filter((p) => modelKey(p) === k), (a, b) => (a.id === product.id ? -1 : b.id === product.id ? 1 : better(a, b)));
}

const GRADE_RANK: Record<string, number> = { A: 0, B: 1, C: 2 };

/** Units a customer would most likely pick first: buyable, then lowest price today, then best grade, then battery. */
const byUnitChoice = (now?: number) => (a: Product, b: Product) =>
  Number(!availability(a).orderable) - Number(!availability(b).orderable) ||
  currentPrice(a, now) - currentPrice(b, now) ||
  (GRADE_RANK[a.unit?.passport.grade ?? ""] ?? 9) - (GRADE_RANK[b.unit?.passport.grade ?? ""] ?? 9) ||
  (b.unit?.passport.batteryHealthPct ?? 0) - (a.unit?.passport.batteryHealthPct ?? 0);

/**
 * Lists show one card per renewed model, not one per tested unit or configuration: the card is the unit
 * a customer would most likely pick (byUnitChoice), and says how many more there are. Its product page
 * lists the other units to choose from. Other products pass through unchanged; the list keeps its
 * order (each card takes its model's first place).
 */
export function oneCardPerModel(products: Product[], now?: number): Product[] {
  const groups = new Map<string, Product[]>();
  for (const p of products) {
    const k = modelKey(p);
    const g = groups.get(k);
    if (g) g.push(p);
    else groups.set(k, [p]);
  }
  const out: Product[] = [];
  for (const g of groups.values()) {
    if (g.length === 1) {
      out.push(g[0]!);
      continue;
    }
    if (g[0]!.mode !== "deed_renewed") {
      const set = choicesAmong(g, byItemChoice(now));
      if (!set) {
        // The same item listed twice (one Deed holds, one ordered in): both stay, as before.
        out.push(...g);
        continue;
      }
      // The list's own first (the best match for a search, the cheapest when sorted by price) that can be bought.
      const shown = g.find((p) => availability(p).orderable) ?? g[0]!;
      const forSale = set.items.filter((i) => availability(i.product).orderable);
      const prices = (forSale.length ? forSale : set.items).map((i) => currentPrice(i.product, now));
      const lowest = Math.min(...prices);
      out.push({
        ...shown,
        choices: {
          by: set.by, count: set.items.length, name: choiceOf(shown)!.name,
          colours: [...new Set(set.items.flatMap((i) => (i.colour ? [i.colour] : [])))],
          from: Math.max(...prices) > lowest && currentPrice(shown, now) === lowest,
        },
      });
      continue;
    }
    const best = [...g].sort(byUnitChoice(now))[0]!;
    const buyable = g.filter((p) => availability(p).orderable);
    const configs = new Set((buyable.length ? buyable : g).map((p) => configLabel(p))).size;
    out.push({ ...best, unitsOfModel: buyable.length || g.length, configsOfModel: configs > 1 ? configs : undefined });
  }
  return out;
}

/** Model and exact configuration (memory, storage …): one search-engine page per configuration. */
export function configKey(p: Product): string {
  return `${modelKey(p)}|${configLabel(p).toLowerCase().replace(/\s+/g, "")}`;
}

/** A unit's configuration, for telling the options of one model apart: "Core i5 · 16 GB · 512 GB". */
export function configLabel(p: Product): string {
  const tail = p.name.split(/\s+[—–]\s+/).slice(1).join(", ");
  if (tail) return tail.replace(/,\s*/g, " · ");
  return p.keySpecs.slice(0, 3).join(" · ");
}

/**
 * The page that stands for a renewed model and configuration in search engines: its best-value unit
 * today. Every unit page of that configuration points to it as canonical, so search engines see one
 * page per configuration (the 16 GB and 32 GB ZBook each keep one) instead of near-copies; a
 * configuration with no unit for sale keeps its own pages.
 */
export function modelPage(product: Product, all: Product[], now?: number): Product {
  if (product.mode !== "deed_renewed") return product;
  // By exact configuration, not model alone: the 32 GB ZBook is a different thing to search for than the 16 GB one.
  const key = configKey(product);
  const forSale = all.filter((p) => p.mode === "deed_renewed" && configKey(p) === key && availability(p).orderable);
  return oneCardPerModel(forSale, now)[0] ?? product;
}

/** The other tested units of a renewed listing's model (any configuration), best value first. */
export function siblingUnits(product: Product, all: Product[], now?: number): Product[] {
  if (product.mode !== "deed_renewed") return [];
  const k = modelKey(product);
  return all.filter((p) => p.id !== product.id && p.mode === "deed_renewed" && p.unit?.available && modelKey(p) === k).sort(byUnitChoice(now));
}

/**
 * ERP names run on with specs after a dash ("HP Omen 16 - Gaming Laptop 16 - am0073dx - ...").
 * The card shows the model, the part before the first dash, when that reads as a name (two words or more); the specs line
 * and the product page carry the rest.
 */
export function modelName(name: string): string {
  const supplierModel = name.match(/^([^,]{5,80}),\s*(?:Intel\b|AMD\b|Height\/Tilt|Connectivity:)/i)?.[1];
  if (supplierModel && /\d/.test(supplierModel)) return supplierModel.trim();
  const parts = name.split(/\s+[-–—|]\s+/);
  const head = parts[0]!.trim();
  // A short variant with no numbers ("Epson 103 Ink Bottle - Cyan", "… - Black") is what tells the item apart
  // from its neighbours: it stays. Spec lists ("— Core i5, 8 GB, 256 GB") are what the card's spec line shows.
  const tail = parts.slice(1).join(" ").trim();
  if (tail && !/\d/.test(tail) && tail.split(/\s+/).length <= 3) return name;
  // A model reads as words: at least two with letters in them ("HP Omen 16"), never sizes alone ('15.6" 30').
  const words = head.split(/\s+/).filter((w) => /[a-z]{2,}/i.test(w)).length;
  return head !== name.trim() && head.length >= 6 && words >= 2 ? head : name;
}

/**
 * A small copy of a product photo for thumbnails (search suggestions, the assistant's answers): the ERP's
 * photo addresses answer a small WebP for ?w=, so a 40 px picture isn't the 1,600 px master. Other links
 * are left as they are.
 */
export function smallPhoto(url: string | undefined, width = 96): string | undefined {
  if (!url) return undefined;
  if (!/\/api\/public\/v1\/(products|catalog-photos)\//.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}w=${width}`;
}

/**
 * A product page heading: the model ("HP ProBook 640 G5") and, under it, what the name says about the build
 * ("Intel Core i5 8th Gen · 16GB RAM · 512GB SSD · 14" FHD Display"), each point once. ERP names often
 * repeat the build after the model ("… 512GB SSD — 8th Gen Intel Core i5, 16GB RAM, 512GB SSD"), which ran
 * to five lines on a phone before the photo.
 */
export function titleParts(name: string): { model: string; build: string } {
  const segs = name
    .split(/\s+[-–—|]\s+|,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const model = segs[0] ?? name;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9.]+/g) ?? []);
  const kept: string[] = [];
  for (const s of segs.slice(1)) {
    const w = words(s);
    // Already said: the same point, or every word of it in one point kept ("8th Gen Intel Core i5" after "Intel Core i5 8th Gen").
    if (kept.some((k) => norm(k) === norm(s) || [...w].every((x) => words(k).has(x)))) continue;
    const seen = words(kept.join(" "));
    if (/\b(?:intel|amd|core|ryzen)\b/i.test(s) && [...w].every((x) => seen.has(x))) continue;
    kept.push(s);
  }
  return { model, build: kept.join(" · ") };
}
