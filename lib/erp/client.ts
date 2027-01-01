import { unstable_cache } from "next/cache";

import "server-only";
import { publishable } from "../grades";

import { ERP_LOCATIONS, type ErpCampaign, type ErpCommerceItem, type ErpContext, listingsFor, needsUnits, slugOf, splitListingId } from "./from-erp";
import { findBySlug } from "./find-by-slug";
import { mockLocations, mockMenuDepartments, mockProducts } from "./mock-data";
import { type DeliveryRate, parseDeliveryRates } from "./delivery-rates";
import { mockDeliveryRates } from "./mock-delivery-rates";
import { parseLocationList, parseMenu, parseProduct, parseProductList } from "./parse";
import type { LeadRequest, LeadResult, Location, Menu, Product } from "./types";
import { storeRatings, withStoreRatings } from "../reviews";
import type { Lang } from "../i18n/config";

/**
 * Server-to-server client for the Deed ERP commerce API (§2, §11).
 *
 * - All endpoints live under /api/public/v1/commerce and need the store's
 *   Partner API key with "Online store" ticked.
 * - The browser never talks to the ERP; this module is server-only.
 * - Catalogue reads are cached on the CDN and tagged, so the ERP is not called
 *   per visit. Signed ERP webhooks (/api/webhooks/erp) expire the tags when a
 *   price, stock level or the Shop menu changes. The hourly revalidate is only
 *   a safety net.
 * - With no ERP_BASE_URL the client serves the sample catalogue in
 *   ./mock-data.ts through the same parsers (not allowed in production).
 */

export const CACHE_TAGS = {
  catalog: "catalog",
  menu: "menu",
  locations: "locations",
  campaigns: "campaigns",
  home: "home",
  profile: "profile",
  product: (id: string) => `product:${id}`,
} as const;

const API_PREFIX = "/api/public/v1/commerce";
const SAFETY_NET_SECONDS = 3600;
/**
 * Store settings (contact details, social links, menu, campaigns and their posters, home slides,
 * shops and delivery rates): small reads, refreshed every minute off the live site. The live site
 * hears of every change from the ERP's webhooks within seconds; a test or local store often can't be
 * reached by the ERP (a laptop has no public address), so it would wait the full hour without this.
 */
const SETTINGS_REFRESH_SECONDS = process.env.SITE_ENV === "production" ? SAFETY_NET_SECONDS : 60;
/**
 * Products (and with them deal prices, stock and photos) the same way: the live site hears of a change
 * from the ERP's webhook, a local or test store re-reads within a minute (in the background, so no page
 * waits for it). Without this a campaign saved in the ERP showed its prices up to an hour later.
 */
const PRODUCTS_REFRESH_SECONDS = SETTINGS_REFRESH_SECONDS;
// The ERP's product record can take several seconds on a large catalogue.
const TIMEOUT_MS = 20_000;

export class ErpUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ErpUnavailableError";
  }
}

export function isMockMode(): boolean {
  return !process.env.ERP_BASE_URL;
}

function assertNotMockInProduction() {
  if (isMockMode() && process.env.SITE_ENV === "production") {
    throw new Error("ERP_BASE_URL is not set. The sample catalogue cannot be served on the production site.");
  }
}

function erpUrl(path: string, query?: Record<string, string | undefined>): string {
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const url = new URL(`${base}${API_PREFIX}${path}`);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, v);
  return url.toString();
}

function authHeaders(): HeadersInit {
  const key = process.env.ERP_API_KEY;
  if (!key) throw new ErpUnavailableError("ERP_API_KEY is not set.");
  return { Authorization: `Bearer ${key}`, Accept: "application/json" };
}

/** The ERP allows 120 API requests a minute per key; a 429 says how long to wait (Retry-After). 502/503/504 are retried too. */
const MAX_TRIES = 4;
const MAX_WAIT_MS = 30_000;

async function erpGet(path: string, tags: string[], query?: Record<string, string | undefined>, refreshSeconds = SAFETY_NET_SECONDS): Promise<unknown> {
  const url = erpUrl(path, query);
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        headers: authHeaders(),
        next: { tags, revalidate: refreshSeconds },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new ErpUnavailableError(`ERP request failed: GET ${path}`, { cause: err });
    }
    if (res.status === 429 && attempt < MAX_TRIES) {
      const after = Number(res.headers.get("retry-after"));
      const wait = Math.min(MAX_WAIT_MS, (Number.isFinite(after) && after > 0 ? after * 1000 : 2000 * attempt) + Math.floor(Math.random() * 500));
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    // 502/503/504 come from the ERP's proxy while the ERP restarts (a deploy, a PM2 restart). Try once
    // more a second later, as lib/erp/business does; only once, so a real outage can't stall a page
    // that reads hundreds of products.
    if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt === 1) {
      await new Promise((r) => setTimeout(r, 1000 + Math.floor(Math.random() * 300)));
      continue;
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new ErpUnavailableError(`ERP returned ${res.status} for GET ${path}`);
    return res.json();
  }
}

/** Accepts a bare list, `{ data: [...], next_cursor }`, or the ERP's `{ items, pagination: { totalPages } }`. */
function unwrapPage(body: unknown): { items: unknown[]; next?: string; totalPages?: number } {
  if (Array.isArray(body)) return { items: body };
  if (body && typeof body === "object") {
    const o = body as Record<string, unknown>;
    const items = Array.isArray(o.items) ? o.items : Array.isArray(o.data) ? o.data : Array.isArray(o.results) ? o.results : [];
    const next = typeof o.next_cursor === "string" && o.next_cursor ? o.next_cursor : undefined;
    const pages = Number((o.pagination as { totalPages?: unknown } | undefined)?.totalPages);
    return { items, next, totalPages: Number.isFinite(pages) && pages > 0 ? pages : undefined };
  }
  return { items: [] };
}

function unwrapOne(body: unknown): unknown {
  if (body && typeof body === "object" && "data" in (body as object)) return (body as { data: unknown }).data;
  return body;
}

// ---------------------------------------------------------------- catalogue

let mockCatalogue: Product[] | undefined;
const mockPrices = ((globalThis as unknown as { __deedMockPrices?: Map<string, number> }).__deedMockPrices ??= new Map());
function mockList(): Product[] {
  mockCatalogue ??= parseProductList(mockProducts);
  if (!mockPrices.size) return mockCatalogue;
  // Test sites: a price changed with mockSetPrice replaces any campaign price, as an ERP price change would.
  return mockCatalogue.map((p) => (mockPrices.has(p.id) ? { ...p, price: mockPrices.get(p.id)!, campaign: undefined } : p));
}

/** Test sites only: change a sample product's price, as a price change in the ERP would (price alerts, Phase 4). */
export function mockSetPrice(productId: string, price: number) {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
  mockPrices.set(productId, Math.max(1, Math.round(price)));
}

// The Deed ERP's commerce catalogue: { items, pagination: { page, totalPages } }, items in the
// ERP's own shape (lib/commerce/catalog.server.ts there), turned into listings by ./from-erp.

const isErpItem = (x: unknown): x is ErpCommerceItem => Boolean(x && typeof x === "object" && "productType" in x && "serialTracked" in x);

async function erpContext(): Promise<ErpContext> {
  const [menu, campaigns] = await Promise.all([getMenu().catch(() => ({ departments: [] }) as Menu), getCampaigns().catch(() => [])]);
  const campaignByProduct = new Map<string, ErpCampaign>();
  for (const c of campaigns) for (const id of c.productIds) campaignByProduct.set(id, c);
  const byCategory = new Map<string, string>();
  for (const d of menu.departments) {
    for (const c of d.categories) byCategory.set(c.name.toLowerCase(), d.slug);
    for (const g of d.groups) {
      byCategory.set(g.name.toLowerCase(), byCategory.get(g.name.toLowerCase()) ?? d.slug);
      for (const c of g.categories) byCategory.set(c.name.toLowerCase(), d.slug);
    }
  }
  return {
    erpBase: erpBase(),
    departmentOf: (category: string) => byCategory.get(category.toLowerCase()) ?? "other",
    campaignOf: (productId: string) => campaignByProduct.get(productId),
  };
}

const erpBase = () => process.env.ERP_BASE_URL!.replace(/\/+$/, "");
const absolute = (url: string) => (/^https?:\/\//.test(url) ? url : `${erpBase()}${url.startsWith("/") ? "" : "/"}${url}`);

// ---------------------------------------------------------------- campaigns

/** A poster image the ERP made for a campaign, at a full address. */
export interface CampaignPoster {
  url: string;
  width: number;
  height: number;
}

/** A campaign as the store uses it: where it shows and its posters. Prices come with the products. */
export interface StoreCampaign {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  placements: string[];
  productIds: string[];
  posters: { byProduct: Record<string, CampaignPoster>; wide?: CampaignPoster; phone?: CampaignPoster; alt: string; link?: string };
}

function poster(v: unknown): CampaignPoster | undefined {
  const o = v as { url?: unknown; width?: unknown; height?: unknown } | null | undefined;
  if (!o || typeof o.url !== "string" || !o.url) return undefined;
  return { url: absolute(o.url), width: Number(o.width) || 1200, height: Number(o.height) || 630 };
}

function toCampaign(raw: ErpCampaign): StoreCampaign | undefined {
  if (!raw || typeof raw.campaignId !== "string" || typeof raw.name !== "string" || !raw.startsAt || !raw.endsAt) return undefined;
  const p = raw.posters ?? {};
  const byProduct: Record<string, CampaignPoster> = {};
  for (const x of p.products ?? []) {
    const img = poster(x);
    if (img && typeof x.productId === "string") byProduct[x.productId] = img;
  }
  return {
    id: raw.campaignId,
    name: raw.name.trim(),
    startsAt: raw.startsAt,
    endsAt: raw.endsAt,
    placements: Array.isArray(raw.placements) ? raw.placements.filter((s) => typeof s === "string") : [],
    productIds: Array.isArray(raw.productIds) ? raw.productIds.filter((s) => typeof s === "string") : [],
    posters: { byProduct, wide: poster(p.wide), phone: poster(p.phone), alt: p.alt?.trim() || raw.name.trim(), link: typeof p.link === "string" && p.link ? p.link : undefined },
  };
}

async function getCampaigns(): Promise<ErpCampaign[]> {
  if (isMockMode()) return [];
  const body = await erpGet("/campaigns", [CACHE_TAGS.catalog, CACHE_TAGS.campaigns], undefined, SETTINGS_REFRESH_SECONDS);
  return unwrapPage(body).items as ErpCampaign[];
}

/** GET /campaigns: campaigns set up in the ERP that are running now, with their placements and posters. */
export async function getLiveCampaigns(now: number = Date.now()): Promise<StoreCampaign[]> {
  assertNotMockInProduction();
  const all = (await getCampaigns().catch((err) => (console.error("[erp] campaigns unavailable", err), []))).map(toCampaign);
  return all.filter((c): c is StoreCampaign => Boolean(c) && Date.parse(c!.startsAt) <= now && now < Date.parse(c!.endsAt));
}

// ---------------------------------------------------------------- home slides

/** One slide in the home page carousel, set up in the ERP (Settings → Online store → Home slides). */
export interface HomeSlide {
  id: string;
  /** The tab under the carousel, e.g. "Black November". */
  label: string;
  eyebrow?: string;
  title: string;
  text?: string;
  /** Button text; the page uses its own "Shop now" in the shopper's language when the ERP sends none. */
  button?: string;
  /** Where the slide and its button go: a store path such as "/deals" or "/lipa-pole-pole". */
  link: string;
  /** "campaign" draws the slide in campaign black; "light" (default) on off-white. */
  tone: "campaign" | "light";
  /** A product to show on the slide with its live price; its photo is used when there is no image. */
  productId?: string;
  image?: CampaignPoster;
  imageAlt?: string;
}

/**
 * Only links into this store: a path ("/deals") or a full address on the store's own
 * host. Anything else is dropped, so a typo in the ERP can't send shoppers elsewhere.
 */
export function storeLink(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const v = raw.trim();
  if (v.startsWith("/") && !v.startsWith("//")) return v;
  try {
    const u = new URL(v);
    const site = new URL(process.env.SITE_URL ?? "http://localhost:3000");
    if (u.protocol === "https:" || u.protocol === "http:") if (u.host === site.host) return `${u.pathname}${u.search}${u.hash}` || "/";
  } catch {}
  return undefined;
}

/** Copy the ERP may send per language: English at the top level, Kiswahili under `sw`. */
const SLIDE_COPY = ["label", "eyebrow", "title", "text", "button", "buttonText", "imageAlt"] as const;

/** A date the ERP sent but that can't be read hides the slide, so a typo can't keep a slide up for good. */
function badDate(v: unknown): boolean {
  return v !== undefined && v !== null && v !== "" && !(typeof v === "string" && Number.isFinite(Date.parse(v)));
}

function toSlide(raw: Record<string, unknown>, now: number, lang: Lang): (HomeSlide & { order: number }) | undefined {
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  const str = (k: string) => text(raw[k]);
  // Kiswahili copy, when the ERP sends it, replaces the English field by field; anything missing stays English.
  const local = lang === "en" ? undefined : (raw[lang] as Record<string, unknown> | undefined);
  const copy = (k: (typeof SLIDE_COPY)[number]) => (local && typeof local === "object" ? text(local[k]) : undefined) ?? str(k);
  const id = str("id") ?? str("slideId");
  const title = copy("title");
  const link = storeLink(raw.link);
  if (!id || !title || !link || raw.active === false) return undefined;
  if (badDate(raw.startsAt) || badDate(raw.endsAt)) return undefined;
  const starts = str("startsAt"), ends = str("endsAt");
  if ((starts && Date.parse(starts) > now) || (ends && Date.parse(ends) <= now)) return undefined;
  const order = typeof raw.order === "number" || (typeof raw.order === "string" && raw.order.trim()) ? Number(raw.order) : NaN;
  return {
    id,
    label: copy("label") ?? title,
    eyebrow: copy("eyebrow"),
    title,
    text: copy("text"),
    button: copy("button") ?? copy("buttonText"),
    link,
    tone: raw.tone === "campaign" ? "campaign" : "light",
    productId: str("productId"),
    image: poster(raw.image),
    imageAlt: copy("imageAlt"),
    // Slides without an order go after the ordered ones, in the ERP's own order.
    order: Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER,
  };
}

let storeContentWarned = false;

/**
 * GET /store-content: the grade guide, extra buying guides and Xpress courses staff edit in the
 * ERP (E-commerce › Content). Null when the ERP has none or doesn't serve it yet: the store then
 * uses its built-in wording (lib/store-content.ts). Refreshed with the menu.
 */
export async function getStoreContentRaw(): Promise<unknown> {
  if (isMockMode()) return null;
  return erpGet("/store-content", [CACHE_TAGS.menu], undefined, SETTINGS_REFRESH_SECONDS).catch((err) => {
    if (!storeContentWarned) console.warn(`[erp] store content not available, using the built-in wording (${err instanceof Error ? err.message : String(err)})`);
    storeContentWarned = true;
    return null;
  });
}

let homeSlidesWarned = false;

/**
 * GET /home-slides: the carousel slides, in order, that are live now (at most 6).
 * Empty when the ERP has none (or doesn't serve them yet); the home page then builds
 * its own from the live campaign, the newest tested unit, Lipa Pole Pole and trade-in.
 */
export async function getHomeSlides(now: number = Date.now(), lang: Lang = "en"): Promise<HomeSlide[]> {
  if (isMockMode()) return [];
  // Home slides are optional: an ERP without them (no endpoint yet, or a gateway error such as 502)
  // leaves the carousel built from live campaigns and stock. A note once, not an error on every page view.
  const body = await erpGet("/home-slides", [CACHE_TAGS.home], undefined, SETTINGS_REFRESH_SECONDS).catch((err) => {
    if (!homeSlidesWarned) console.warn(`[erp] home slides not available, using the built-in carousel (${err instanceof Error ? err.message : String(err)})`);
    homeSlidesWarned = true;
    return null;
  });
  return body ? parseHomeSlides(body, now, lang) : [];
}

/** The slides that are live at `now`, in order, at most six; ones without a title or a store link are dropped. */
export function parseHomeSlides(body: unknown, now: number, lang: Lang = "en"): HomeSlide[] {
  return unwrapPage(body)
    .items.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
    .map((x) => toSlide(x, now, lang))
    .filter((x): x is HomeSlide & { order: number } => Boolean(x))
    .sort((a, b) => a.order - b.order)
    .slice(0, 6)
    .map(({ order: _order, ...s }) => s);
}

/**
 * The product a slide shows. The ERP may name a store listing or its own product id; a renewed
 * laptop is listed once per tested unit, so its product id picks the cheapest unit on sale.
 * Only products that can be ordered now: a sold unit isn't advertised.
 */
export function slideProduct(productId: string | undefined, sellable: Product[], priceOf: (p: Product) => number): Product | undefined {
  if (!productId) return undefined;
  const exact = sellable.find((p) => p.id === productId);
  if (exact) return exact;
  return sellable.filter((p) => splitListingId(p.id).productId === productId).sort((a, b) => priceOf(a) - priceOf(b))[0];
}

/** A refurbished product's tested units come with its own record (GET /products/{id}). */
async function withUnits(item: ErpCommerceItem): Promise<ErpCommerceItem> {
  if (!needsUnits(item)) return item;
  const body = (await erpGet(`/products/${encodeURIComponent(item.id)}`, [CACHE_TAGS.catalog, CACHE_TAGS.product(item.id)], undefined, PRODUCTS_REFRESH_SECONDS)) as { item?: unknown } | null;
  return isErpItem(body?.item) ? body.item : { ...item, units: [] };
}

async function mapLimited<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

/** ERP items → store listings; two listings never share a slug. */
async function toListings(items: unknown[]): Promise<unknown[]> {
  const ctx = await erpContext();
  const erpItems = items.filter(isErpItem);
  const full = await mapLimited(erpItems, 4, (i) => withUnits(i).catch((err) => (console.warn(`[erp] units for ${i.id} unavailable, listed without units: ${(err as Error).message}`), { ...i, units: [] })));
  const raw = [...items.filter((x) => !isErpItem(x)), ...full.flatMap((i) => listingsFor(i, ctx))];
  const seen = new Set<string>();
  for (const r of raw as { slug?: string; id?: string }[]) {
    if (r.slug && seen.has(r.slug)) r.slug = `${r.slug}-${slugOf(String(r.id)).slice(-6)}`;
    if (r.slug) seen.add(r.slug);
  }
  return raw;
}

/** GET /products: every product shown on the online store. */
export async function getProducts(): Promise<Product[]> {
  assertNotMockInProduction();
  await tagWithCatalogue();
  // Ratings always come from the store's published verified-buyer reviews (§12, §17).
  return listed(isMockMode() ? mockList() : await catalogue());
}

// What every page asks for: the catalogue's publishable products, with the store's ratings on them.
// The SAME list is handed out until the catalogue or the ratings change. Making it afresh for each
// visit copied every product on every page that reads the catalogue (search, cart, checkout, account),
// and threw away whatever had been worked out from the list: the search index was rebuilt per search.
// The list is frozen, because it is shared: sort or filter a copy ([...products], .filter()), never it.
const listings = new WeakMap<Product[], { ratings: object; products: Product[] }>();

async function listed(source: Product[]): Promise<Product[]> {
  const ratings = await storeRatings();
  const kept = listings.get(source);
  if (kept && kept.ratings === ratings) return kept.products;
  const products = Object.freeze(await withStoreRatings(source.filter(publishable), ratings)) as Product[];
  listings.set(source, { ratings, products });
  return products;
}

/**
 * Ties the page being made to the catalogue, so an ERP change expires it. The pages share one catalogue held
 * in memory (below), and only the page that happened to read it from the ERP was tied to it: the others kept
 * their old price after a change until their own minute, or hour, was up.
 */
const catalogueMark = unstable_cache(async () => 1, ["catalogue-mark"], { tags: [CACHE_TAGS.catalog], revalidate: SAFETY_NET_SECONDS });
async function tagWithCatalogue(): Promise<void> {
  // Outside a page (a script, a test) there is no cache to tie to.
  if (!isMockMode()) await catalogueMark().catch(() => 0);
}

// Pages built or rendered at the same moment share one catalogue read, so the store
// stays well inside the ERP's request limit. Kept briefly; the data cache and the
// ERP's change webhooks decide freshness beyond that.
const SHARE_MS = 30_000;
const shared = globalThis as unknown as { __deedCatalogue?: { at: number; listings: Promise<Product[]> } };

function catalogue(): Promise<Product[]> {
  const now = Date.now();
  if (shared.__deedCatalogue && now - shared.__deedCatalogue.at < SHARE_MS) return shared.__deedCatalogue.listings;
  const listings = readCatalogue();
  shared.__deedCatalogue = { at: now, listings };
  // A failed read isn't shared: the next request tries again.
  listings.catch(() => {
    if (shared.__deedCatalogue?.listings === listings) shared.__deedCatalogue = undefined;
  });
  return listings;
}

async function readCatalogue(): Promise<Product[]> {
  const all: unknown[] = [];
  let cursor: string | undefined;
  // withUnits: refurbished products come with their tested units, so there is no extra call for each of them.
  const read = async (page: number) =>
    unwrapPage(await erpGet("/products", [CACHE_TAGS.catalog], { page: String(page), pageSize: "100", withUnits: "1", cursor, limit: "200" }, PRODUCTS_REFRESH_SECONDS));
  // Follow pages (the ERP's page / totalPages, or a cursor); stop after 100 as a guard against a loop.
  for (let page = 1; page <= 100; page++) {
    const { items, next, totalPages } = await read(page);
    all.push(...items);
    if (totalPages !== undefined) {
      // The ERP said how many there are: the rest are read side by side.
      const rest = Array.from({ length: Math.min(totalPages, 100) - page }, (_, i) => page + 1 + i);
      for (const r of await mapLimited(rest, 4, read)) all.push(...r.items);
      break;
    }
    if (!next) break;
    cursor = next;
  }
  return parseProductList(await toListings(all));
}

/** An ERP change webhook drops the shared catalogue at once, as it expires the cache tags. */
export function forgetSharedCatalogue() {
  shared.__deedCatalogue = undefined;
}

/** GET /products/{id}: one product plus every sellable unit's passport. A renewed listing's id names its unit. */
export async function getProduct(id: string): Promise<Product | null> {
  assertNotMockInProduction();
  await tagWithCatalogue();
  const found = isMockMode() ? (mockList().find((p) => p.id === id) ?? null) : await (async () => {
    // Most products are in the shared catalogue read; only others need the ERP's single-product call.
    const listed = (await catalogue().catch(() => [] as Product[])).find((p) => p.id === id);
    if (listed) return listed;
    const { productId } = splitListingId(id);
    const body = await erpGet(`/products/${encodeURIComponent(productId)}`, [CACHE_TAGS.catalog, CACHE_TAGS.product(productId)], undefined, PRODUCTS_REFRESH_SECONDS);
    if (body === null) return null;
    const item = (body as { item?: unknown }).item ?? unwrapOne(body);
    if (!isErpItem(item)) return parseProduct(item);
    const listing = (await toListings([item])).find((l) => (l as { id?: string }).id === id);
    return listing ? parseProduct(listing) : null;
  })();
  return found && publishable(found) ? (await withStoreRatings([found]))[0]! : null;
}

/** Product pages are addressed by slug; the ERP by id. */
export async function getProductBySlug(slug: string, renewed = false): Promise<Product | null> {
  // The catalogue already carries everything a product page shows (units included), so a
  // page needs no second ERP call; it's as fresh as the catalogue.
  return findBySlug(await getProducts(), slug, renewed);
}

// ---------------------------------------------------------------- menu

function countFor(products: Product[], filter: (p: Product) => boolean): number {
  return products.filter(filter).reduce((n, p) => {
    if (p.mode === "deed_renewed") return n + (p.unit?.available ? 1 : 0);
    return n + p.stock.reduce((s, l) => s + l.quantity, 0);
  }, 0);
}

const MOCK_GROUP: Record<string, string> = {
  "renewed-laptops": "Laptops", "new-laptops": "Laptops", desktops: "Desktops", monitors: "Monitors",
  printers: "Printers", "toner-and-ink": "Printer ink & toner", "cctv-kits": "Kits & alarms",
  routers: "Routers & Wi-Fi", ups: "UPS & power backups", "ram-and-ssds": "Storage & memory", office: "Office & productivity",
};

function buildMockMenu(): Menu {
  const products = mockList();
  const departments = mockMenuDepartments.map((d) => {
    const inDept = products.filter((p) => p.departmentSlug === d.slug);
    const categories = [...new Map(inDept.map((p) => [p.categorySlug, p.categoryName])).entries()].map(([slug, name]) => ({
      slug,
      name,
      count: countFor(inDept, (p) => p.categorySlug === slug),
    }));
    // Group headings as Settings → Online store would set them; a heading whose only link has its own name shows alone.
    const byGroup = new Map<string, typeof categories>();
    for (const c of categories) {
      const g = MOCK_GROUP[c.slug] ?? d.name;
      byGroup.set(g, [...(byGroup.get(g) ?? []), c]);
    }
    const groups = [...byGroup.entries()].map(([name, cats]) => ({
      name,
      count: cats.reduce((n, c) => n + c.count, 0),
      categories: cats.length === 1 && cats[0]?.name === name ? [] : cats,
    }));
    return { ...d, count: countFor(inDept, () => true), categories, groups };
  });
  return parseMenu({ departments });
}

/** GET /menu: Shop menu departments (ERP → Settings → Online store) with counts. */
export async function getMenu(): Promise<Menu> {
  assertNotMockInProduction();
  if (isMockMode()) return buildMockMenu();
  const body = await erpGet("/menu", [CACHE_TAGS.menu], undefined, SETTINGS_REFRESH_SECONDS);
  return parseMenu(unwrapOne(body) ?? { departments: [] });
}

// ---------------------------------------------------------------- store profile

/**
 * GET /store-profile: the phone, WhatsApp, email, support hours and social links set in the ERP
 * (E-commerce → Settings → Contact details / Social links). Tagged with the menu, so the ERP's
 * menu.changed webhook refreshes it too. Null in sample mode or when the ERP doesn't serve it yet.
 */
export async function getStoreProfileBody(): Promise<unknown | null> {
  if (isMockMode()) return null;
  return erpGet("/store-profile", [CACHE_TAGS.menu, CACHE_TAGS.profile], undefined, SETTINGS_REFRESH_SECONDS);
}

// ---------------------------------------------------------------- locations

/** GET /locations: collection points with address, map pin and hours. */
export async function getLocations(): Promise<Location[]> {
  assertNotMockInProduction();
  if (isMockMode()) return parseLocationList(mockLocations);
  const body = await erpGet("/locations", [CACHE_TAGS.locations], undefined, SETTINGS_REFRESH_SECONDS);
  if (body !== null) return parseLocationList(unwrapPage(body).items);
  // The ERP doesn't serve /locations yet: its collection points, with details from STORE_LOCATIONS.
  return fallbackLocations();
}

/** GET /delivery-rates: places the store delivers to, with fee and time. [] when the ERP has none (flat fee). */
export async function getDeliveryRates(): Promise<DeliveryRate[]> {
  assertNotMockInProduction();
  if (isMockMode()) return mockDeliveryRates;
  const body = await erpGet("/delivery-rates", [CACHE_TAGS.locations], undefined, SETTINGS_REFRESH_SECONDS);
  return body === null ? [] : parseDeliveryRates(unwrapPage(body).items);
}

/**
 * STORE_LOCATIONS (JSON): { "shop": { "address": "…", "town": "Nairobi", "lat": -1.28, "lng": 36.82, "hours": [{ "days": "Mon–Sat", "hours": "8:30–18:30" }] }, "warehouse": { … } }.
 * A point without an entry is listed by name only until it's set.
 */
function fallbackLocations(): Location[] {
  let extra: Record<string, Partial<Location>> = {};
  try {
    extra = JSON.parse(process.env.STORE_LOCATIONS || "{}");
  } catch {
    console.error("[erp] STORE_LOCATIONS is not valid JSON");
  }
  return Object.entries(ERP_LOCATIONS).map(([id, name]) => ({ id, name, kind: "shop" as const, address: extra[id]?.address ?? "Nairobi", town: extra[id]?.town ?? "Nairobi", lat: Number(extra[id]?.lat) || 0, lng: Number(extra[id]?.lng) || 0, hours: Array.isArray(extra[id]?.hours) ? extra[id]!.hours! : [] }));
}

// ---------------------------------------------------------------- email sign-up

/** POST /subscribers (to agree): the footer's email sign-up (A1.1). The ERP keeps the list and the consent. */
export async function subscribeEmail(req: { email: string; lang: "en" | "sw"; source: string }): Promise<void> {
  assertNotMockInProduction();
  if (isMockMode()) {
    console.info("[erp:mock] email sign-up received", { lang: req.lang, source: req.source });
    return;
  }

  let res: Response;
  try {
    res = await fetch(erpUrl("/subscribers"), {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(req),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new ErpUnavailableError("ERP request failed: POST /subscribers", { cause: err });
  }
  // 409: already on the list, which is fine.
  if (!res.ok && res.status !== 409) throw new ErpUnavailableError(`ERP returned ${res.status} for POST /subscribers`);
}

// ---------------------------------------------------------------- leads

/** POST /leads: IT-service and business quote requests go to the ERP CRM. */
export async function createLead(lead: LeadRequest): Promise<LeadResult> {
  assertNotMockInProduction();
  if (isMockMode()) {
    console.info("[erp:mock] lead received", { kind: lead.kind, serviceType: lead.serviceType, source: lead.source });
    return { reference: `LEAD-SAMPLE-${Date.now().toString(36).toUpperCase()}` };
  }

  let res: Response;
  try {
    res = await fetch(erpUrl("/leads"), {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(lead),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new ErpUnavailableError("ERP request failed: POST /leads", { cause: err });
  }
  if (!res.ok) throw new ErpUnavailableError(`ERP returned ${res.status} for POST /leads`);
  const body = unwrapOne(await res.json()) as Record<string, unknown> | null;
  const reference = body && typeof body.reference === "string" ? body.reference : "";
  return { reference };
}
