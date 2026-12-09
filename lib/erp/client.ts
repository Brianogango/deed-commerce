import "server-only";

import { ERP_LOCATIONS, type ErpCommerceItem, listingsFor, needsUnits, slugOf, splitListingId } from "./from-erp";
import { mockLocations, mockMenuDepartments, mockProducts } from "./mock-data";
import { parseLocationList, parseMenu, parseProduct, parseProductList } from "./parse";
import type { LeadRequest, LeadResult, Location, Menu, Product } from "./types";
import { withStoreRatings } from "../reviews";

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
  product: (id: string) => `product:${id}`,
} as const;

const API_PREFIX = "/api/public/v1/commerce";
const SAFETY_NET_SECONDS = 3600;
const TIMEOUT_MS = 8000;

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

async function erpGet(path: string, tags: string[], query?: Record<string, string | undefined>): Promise<unknown> {
  const url = erpUrl(path, query);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: authHeaders(),
      next: { tags, revalidate: SAFETY_NET_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new ErpUnavailableError(`ERP request failed: GET ${path}`, { cause: err });
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new ErpUnavailableError(`ERP returned ${res.status} for GET ${path}`);
  return res.json();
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

async function erpContext() {
  const menu = await getMenu().catch(() => ({ departments: [] }) as Menu);
  const byCategory = new Map<string, string>();
  for (const d of menu.departments) {
    for (const c of d.categories) byCategory.set(c.name.toLowerCase(), d.slug);
    for (const g of d.groups) {
      byCategory.set(g.name.toLowerCase(), byCategory.get(g.name.toLowerCase()) ?? d.slug);
      for (const c of g.categories) byCategory.set(c.name.toLowerCase(), d.slug);
    }
  }
  return { erpBase: process.env.ERP_BASE_URL!.replace(/\/+$/, ""), departmentOf: (category: string) => byCategory.get(category.toLowerCase()) ?? "other" };
}

/** A refurbished product's tested units come with its own record (GET /products/{id}). */
async function withUnits(item: ErpCommerceItem): Promise<ErpCommerceItem> {
  if (!needsUnits(item)) return item;
  const body = (await erpGet(`/products/${encodeURIComponent(item.id)}`, [CACHE_TAGS.catalog, CACHE_TAGS.product(item.id)])) as { item?: unknown } | null;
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
  const full = await mapLimited(erpItems, 4, (i) => withUnits(i).catch((err) => (console.error(`[erp] units for ${i.id} unavailable`, err), { ...i, units: [] })));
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
  // Ratings always come from the store's published verified-buyer reviews (§12, §17).
  if (isMockMode()) return withStoreRatings(mockList());

  const all: unknown[] = [];
  let cursor: string | undefined;
  // Follow pages (the ERP's page / totalPages, or a cursor); stop after 100 as a guard against a loop.
  for (let page = 1; page <= 100; page++) {
    const body = await erpGet("/products", [CACHE_TAGS.catalog], { page: String(page), pageSize: "100", cursor, limit: "200" });
    const { items, next, totalPages } = unwrapPage(body);
    all.push(...items);
    if (totalPages !== undefined ? page >= totalPages : !next) break;
    cursor = next;
  }
  return withStoreRatings(parseProductList(await toListings(all)));
}

/** GET /products/{id}: one product plus every sellable unit's passport. A renewed listing's id names its unit. */
export async function getProduct(id: string): Promise<Product | null> {
  assertNotMockInProduction();
  const found = isMockMode() ? (mockList().find((p) => p.id === id) ?? null) : await (async () => {
    const { productId } = splitListingId(id);
    const body = await erpGet(`/products/${encodeURIComponent(productId)}`, [CACHE_TAGS.catalog, CACHE_TAGS.product(productId)]);
    if (body === null) return null;
    const item = (body as { item?: unknown }).item ?? unwrapOne(body);
    if (!isErpItem(item)) return parseProduct(item);
    const listing = (await toListings([item])).find((l) => (l as { id?: string }).id === id);
    return listing ? parseProduct(listing) : null;
  })();
  return found ? (await withStoreRatings([found]))[0]! : null;
}

/** Product pages are addressed by slug; the ERP by id. */
export async function getProductBySlug(slug: string): Promise<Product | null> {
  const match = (await getProducts()).find((p) => p.slug === slug);
  if (!match) return null;
  return getProduct(match.id);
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
  const body = await erpGet("/menu", [CACHE_TAGS.menu]);
  return parseMenu(unwrapOne(body) ?? { departments: [] });
}

// ---------------------------------------------------------------- locations

/** GET /locations: collection points with address, map pin and hours. */
export async function getLocations(): Promise<Location[]> {
  assertNotMockInProduction();
  if (isMockMode()) return parseLocationList(mockLocations);
  const body = await erpGet("/locations", [CACHE_TAGS.locations]);
  if (body !== null) return parseLocationList(unwrapPage(body).items);
  // The ERP doesn't serve /locations yet: its collection points, with details from STORE_LOCATIONS.
  return fallbackLocations();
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

// ---------------------------------------------------------------- campaigns (posters)

export interface CampaignPoster { url: string; width: number; height: number }
export interface StoreCampaign {
  campaignId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  live: boolean;
  placements: string[];
  productIds: string[];
  /** Made in the ERP (E-commerce → Promotions → Posters). No banner poster: show the text banner. */
  posters: {
    alt: string;
    link: string | null;
    wide: CampaignPoster | null;
    phone: CampaignPoster | null;
    /** One poster per product on offer, like the shop's social posts; each opens that product's offer. */
    products: (CampaignPoster & { productId: string })[];
  };
}

function posterOf(v: unknown): CampaignPoster | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o.url !== "string" || !o.url.startsWith("/api/public/")) return null;
  const width = Number(o.width), height = Number(o.height);
  if (!(width > 0 && height > 0)) return null;
  // The ERP sends its own path; the picture is public, so the browser fetches it from the ERP.
  return { url: `${process.env.ERP_BASE_URL!.replace(/\/+$/, "")}${o.url}`, width, height };
}

/** Only a store path or an https link may come from the ERP. */
function safeLink(v: unknown): string | null {
  if (typeof v !== "string") return null;
  return /^\/(?!\/)[\w\-/?=&.%#]*$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null;
}

/** GET /campaigns: live and coming campaigns, with their posters. Empty in mock mode or when the ERP is older. */
export async function getCampaigns(): Promise<StoreCampaign[]> {
  assertNotMockInProduction();
  if (isMockMode()) return [];
  const body = await erpGet("/campaigns", [CACHE_TAGS.campaigns, CACHE_TAGS.menu]).catch((err) => {
    console.error("[erp] campaigns", err);
    return null;
  });
  if (body === null) return [];
  return unwrapPage(body).items.flatMap((raw) => {
    const o = raw as Record<string, unknown>;
    if (typeof o.campaignId !== "string" || typeof o.name !== "string") return [];
    const p = (o.posters ?? {}) as Record<string, unknown>;
    return [{
      campaignId: o.campaignId,
      name: o.name.slice(0, 120),
      startsAt: String(o.startsAt ?? ""),
      endsAt: String(o.endsAt ?? ""),
      live: o.live === true,
      placements: Array.isArray(o.placements) ? o.placements.filter((x): x is string => typeof x === "string") : [],
      productIds: Array.isArray(o.productIds) ? o.productIds.filter((x): x is string => typeof x === "string") : [],
      posters: {
        alt: typeof p.alt === "string" && p.alt.trim() ? p.alt.trim().slice(0, 200) : o.name.slice(0, 120),
        link: safeLink(p.link),
        wide: posterOf(p.wide),
        phone: posterOf(p.phone),
        products: (Array.isArray(p.products) ? p.products : []).slice(0, 40).flatMap((x) => {
          const productId = (x as { productId?: unknown })?.productId;
          const img = posterOf(x);
          return typeof productId === "string" && img ? [{ ...img, productId }] : [];
        }),
      },
    }];
  });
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
