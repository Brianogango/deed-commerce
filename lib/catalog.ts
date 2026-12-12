import type { CampaignPrice, Product } from "./erp/types";
import { splitListingId } from "./erp/from-erp";
import { compareValues, FACET_DEFS, facetLabel, productFacetValues } from "./facets";

/**
 * Display rules for catalogue data. The store never invents a price, a stock
 * level or a grade (§1): everything here only decides how ERP data is shown.
 */

export function activeCampaign(p: Product, now: number = Date.now()): CampaignPrice | undefined {
  const c = p.campaign;
  if (!c) return undefined;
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

export type AvailabilityTone = "success" | "warning" | "muted" | "error";

export interface Availability {
  /** Full line for product pages (§14.4 availability line). */
  label: string;
  /** Short line for cards and lists. */
  short: string;
  tone: AvailabilityTone;
  /** Deed holds it now and it can be collected today. */
  collectToday: boolean;
  /** Can be ordered at all (from Deed's stock, or ordered in). */
  orderable: boolean;
  /** No price to show: "Ask for a price" (an item normally ordered in that has no current price or stock). */
  askForPrice?: boolean;
}

const LOW_STOCK = 3;

type L = "en" | "sw";
const AV = {
  en: {
    inStock: "In stock at Deed · Collect today",
    collectToday: "Collect today",
    sold: "Sold · this unit has found a home",
    soldShort: "Sold",
    onlyLeft: (n: number) => `In stock at Deed · Only ${n} left`,
    collectTodayN: (n: number) => `Collect today · ${n}`,
    orderIn: (d: string) => `Ready in ${d} working day${d === "1" ? "" : "s"}`,
    orderInShort: (d: string) => `Ready in ${d} days`,
    ask: "Ask for a price",
    askShort: "Ask for a price",
    out: "Out of stock",
  },
  sw: {
    inStock: "Ipo kwa Deed · Chukua leo",
    collectToday: "Chukua leo",
    sold: "Imeuzwa · kifaa hiki kimepata mwenyewe",
    soldShort: "Imeuzwa",
    onlyLeft: (n: number) => `Ipo kwa Deed · Zimebaki ${n} tu`,
    collectTodayN: (n: number) => `Chukua leo · ${n}`,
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
  if (v?.orderable) {
    const d = readyRange(v);
    return { label: t.orderIn(d), short: t.orderInShort(d), tone: "muted", collectToday: false, orderable: true };
  }
  if (v && !v.orderable) {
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

/** Working days until `qty` is ready, when some of it is ordered in; null when it all comes from Deed's stock. */
export function readyInDays(p: Product, qty: number): { min: number; max: number } | null {
  const own = p.mode === "new_stocked" ? totalStock(p) : 0;
  if (qty <= own || !p.vendorOption?.orderable) return null;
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
  count: number;
  brands: string[];
}

/** The live campaign across the catalogue, for the top bar, banner and deals page. */
export function liveCampaign(products: Product[], now?: number): CampaignSummary | undefined {
  const byId = new Map<string, CampaignSummary>();
  for (const p of products) {
    const c = activeCampaign(p, now);
    if (!c || totalStock(p) === 0) continue;
    const s = byId.get(c.campaignId) ?? { id: c.campaignId, name: c.campaignName, endsAt: c.endsAt, maxPct: 0, count: 0, brands: [] };
    s.count += 1;
    s.maxPct = Math.max(s.maxPct, discountPct(c));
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
export function dealShowsIn(p: Product, campaigns: { id: string; placements: string[] }[], spot: CampaignSpot, now?: number): boolean {
  const c = activeCampaign(p, now);
  if (!c) return false;
  const placements = campaigns.find((x) => x.id === c.campaignId)?.placements;
  return !placements || placements.includes(spot);
}

/** The live campaign for one spot, from the products whose deals may show there. */
export function campaignIn(products: Product[], campaigns: { id: string; placements: string[] }[], spot: CampaignSpot, now?: number) {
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
  /** Ready in a few days (ordered in). With collectToday, both are shown. */
  orderIn: boolean;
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
    v = productFacetValues(p.attributes);
    facetCache.set(p, v);
  }
  return v;
}

/** Values that differ only in case or spacing are one value ("6th Gen" and "6th GEN"). */
const valueKey = (v: string) => v.toLowerCase().replace(/\s+/g, " ").trim();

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
      values: [...values.values()].sort((a, b) => compareValues(def?.sort ?? "alpha", a.value, b.value)),
    });
  }
  // Condition first: it matters most for laptops (A1.4). Then processor, generation, memory, storage, screen.
  return facets.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...f }) => f);
}

export function brandFacet(products: Product[]): Facet {
  // "HP" and "Hp" are one brand: the most common spelling is the one shown.
  const counts = new Map<string, { value: string; count: number; spellings: Map<string, number> }>();
  for (const p of products) {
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

const RESERVED = new Set(["category", "sale", "today", "order", "min", "max", "sort", "brand", "q"]);

export function parseListingQuery(params: Params, facets: Facet[]): ListingQuery {
  const attrs: Record<string, string[]> = {};
  for (const f of facets) {
    if (RESERVED.has(f.id)) continue;
    const allowed = new Map(f.values.map((v) => [valueKey(v.value), v.value]));
    const chosen = [...new Set(list(params[f.id]).flatMap((v) => allowed.get(valueKey(v)) ?? []))];
    if (chosen.length) attrs[f.id] = chosen;
  }
  const sort = list(params.sort)[0];
  return {
    category: list(params.category)[0],
    sale: list(params.sale)[0] === "1",
    collectToday: list(params.today)[0] === "1",
    orderIn: list(params.order)[0] === "1",
    min: positiveInt(params.min),
    max: positiveInt(params.max),
    sort: sort && sort in SORTS ? (sort as SortKey) : "best",
    attrs,
    brands: list(params.brand),
  };
}

export function applyListingQuery(products: Product[], q: ListingQuery, facets: Facet[], now?: number): Product[] {
  const filtered = products.filter((p) => {
    if (q.category && p.categorySlug !== q.category) return false;
    if (q.sale && !activeCampaign(p, now)) return false;
    if (q.collectToday || q.orderIn) {
      const a = availability(p);
      const today = a.collectToday;
      const later = a.orderable && !a.collectToday;
      if (!((q.collectToday && today) || (q.orderIn && later))) return false;
    }
    const price = currentPrice(p, now);
    if (q.min !== undefined && price < q.min) return false;
    if (q.max !== undefined && price > q.max) return false;
    if (q.brands.length && !q.brands.some((b) => valueKey(b) === valueKey(p.brand))) return false;
    const own = facetValuesOf(p);
    for (const [id, values] of Object.entries(q.attrs)) {
      const v = own[id];
      if (!v || !values.some((x) => valueKey(x) === valueKey(v))) return false;
    }
    return true;
  });
  void facets;
  return sortProducts(filtered, q.sort, now);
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

// ---------------------------------------------------------------- search

export interface SearchInterpretation {
  terms: string[];
  maxPrice?: number;
  chips: { label: string; removeQuery: string }[];
}

const STOP = new Set(["a", "an", "the", "for", "my", "with", "and", "of", "to", "in", "laptop?"]);

/**
 * Turns a plain-words query into structured filters the customer can see and
 * correct (A1.6). Only real catalogue products match; nothing is invented.
 */
export function interpretQuery(raw: string): SearchInterpretation {
  let q = raw.toLowerCase().trim();
  let maxPrice: number | undefined;
  const price = q.match(/(?:under|below|less than|max)\s*(?:kes|ksh|sh)?\s*([\d,.]+)\s*(k)?/);
  if (price) {
    const n = Number(price[1]!.replace(/,/g, ""));
    maxPrice = price[2] ? n * 1000 : n;
    q = q.replace(price[0], " ");
  }
  const terms = q
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/\.$/, ""))
    .filter((t) => t.length > 1 && !STOP.has(t));

  const chips: SearchInterpretation["chips"] = [];
  if (maxPrice) chips.push({ label: `Under KES ${maxPrice.toLocaleString("en-KE")}`, removeQuery: raw.replace(price![0], "").trim() });
  for (const t of terms) {
    const rest = raw.replace(new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), "").replace(/\s+/g, " ").trim();
    chips.push({ label: t, removeQuery: rest });
  }
  return { terms, maxPrice, chips };
}

/** Lower-case text a product can be found by (name, specs, condition). */
export function haystack(p: Product): string {
  return [
    p.name,
    p.brand,
    p.categoryName,
    conditionLabel(p),
    p.keySpecs.join(" "),
    Object.values(p.attributes).join(" "),
    p.specs.map((s) => s.value).join(" "),
    p.unit ? `grade ${p.unit.passport.grade}` : "",
  ]
    .join(" ")
    .toLowerCase()
    .replace(/(\d+)\s+(gb|tb)/g, "$1$2");
}

export function searchProducts(products: Product[], interpretation: SearchInterpretation, now?: number): Product[] {
  const { maxPrice } = interpretation;
  const hay = new Map(products.map((p) => [p.id, haystack(p)]));
  const has = (p: Product, t: string) => hay.get(p.id)!.includes(t.replace(/\s+/g, ""));

  // Words the catalogue doesn't know ("for my daughter") are ignored, but if most of
  // the query is unknown ("macbook pro m3"), we show nothing rather than near-misses.
  const known = interpretation.terms.filter((t) => products.some((p) => has(p, t)));
  const unknown = interpretation.terms.length - known.length;
  if (unknown > known.length) return [];
  if (!known.length && !maxPrice) return [];

  const matches = products.filter((p) => known.every((t) => has(p, t)) && (!maxPrice || currentPrice(p, now) <= maxPrice));
  return sortProducts(matches, "best", now);
}

/** Renewed units of the same model and configuration share a card on lists. */
export function modelKey(p: Product): string {
  return p.mode === "deed_renewed" ? `${splitListingId(p.id).productId}|${p.name.trim().toLowerCase()}` : p.id;
}

const GRADE_RANK: Record<string, number> = { A: 0, B: 1, C: 2 };

/**
 * Lists show one card per renewed model and configuration, not one per tested unit: the card is
 * the unit a customer would most likely pick (lowest price today, then best grade, then battery),
 * and says how many more there are. Its product page lists the other units to choose from.
 * Other products pass through unchanged; the list keeps its order (each card takes its model's
 * first place).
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
    const best = [...g].sort(
      (a, b) =>
        currentPrice(a, now) - currentPrice(b, now) ||
        (GRADE_RANK[a.unit?.passport.grade ?? ""] ?? 9) - (GRADE_RANK[b.unit?.passport.grade ?? ""] ?? 9) ||
        (b.unit?.passport.batteryHealthPct ?? 0) - (a.unit?.passport.batteryHealthPct ?? 0),
    )[0]!;
    out.push({ ...best, unitsOfModel: g.length });
  }
  return out;
}

/**
 * The page that stands for a renewed model in search engines: the unit its listing card shows
 * (best value today). Every unit page of that model points to it as canonical, so search engines
 * see one page per model instead of near-copies; a model with no unit for sale keeps its own pages.
 */
export function modelPage(product: Product, all: Product[], now?: number): Product {
  if (product.mode !== "deed_renewed") return product;
  const key = modelKey(product);
  const forSale = all.filter((p) => p.mode === "deed_renewed" && modelKey(p) === key && availability(p).orderable);
  return oneCardPerModel(forSale, now)[0] ?? product;
}

/** The other tested units of a renewed listing's model and configuration, best value first. */
export function siblingUnits(product: Product, all: Product[], now?: number): Product[] {
  if (product.mode !== "deed_renewed") return [];
  const k = modelKey(product);
  return all
    .filter((p) => p.id !== product.id && p.mode === "deed_renewed" && p.unit?.available && modelKey(p) === k)
    .sort(
      (a, b) =>
        currentPrice(a, now) - currentPrice(b, now) ||
        (GRADE_RANK[a.unit?.passport.grade ?? ""] ?? 9) - (GRADE_RANK[b.unit?.passport.grade ?? ""] ?? 9) ||
        (b.unit?.passport.batteryHealthPct ?? 0) - (a.unit?.passport.batteryHealthPct ?? 0),
    );
}
