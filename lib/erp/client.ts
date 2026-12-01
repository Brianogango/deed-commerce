import "server-only";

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

/** Accepts either a bare list or `{ data: [...], next_cursor }`. */
function unwrapPage(body: unknown): { items: unknown[]; next?: string } {
  if (Array.isArray(body)) return { items: body };
  if (body && typeof body === "object") {
    const o = body as Record<string, unknown>;
    const items = Array.isArray(o.data) ? o.data : Array.isArray(o.results) ? o.results : [];
    const next = typeof o.next_cursor === "string" && o.next_cursor ? o.next_cursor : undefined;
    return { items, next };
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

/** GET /products: every product shown on the online store. */
export async function getProducts(): Promise<Product[]> {
  assertNotMockInProduction();
  // Ratings always come from the store's published verified-buyer reviews (§12, §17).
  if (isMockMode()) return withStoreRatings(mockList());

  const all: unknown[] = [];
  let cursor: string | undefined;
  // Follow pages; stop after 100 as a guard against a cursor loop.
  for (let page = 0; page < 100; page++) {
    const body = await erpGet("/products", [CACHE_TAGS.catalog], { cursor, limit: "200" });
    const { items, next } = unwrapPage(body);
    all.push(...items);
    if (!next) break;
    cursor = next;
  }
  return withStoreRatings(parseProductList(all));
}

/** GET /products/{id}: one product plus every sellable unit's passport. */
export async function getProduct(id: string): Promise<Product | null> {
  assertNotMockInProduction();
  const found = isMockMode() ? (mockList().find((p) => p.id === id) ?? null) : await (async () => {
    const body = await erpGet(`/products/${encodeURIComponent(id)}`, [CACHE_TAGS.catalog, CACHE_TAGS.product(id)]);
    return body === null ? null : parseProduct(unwrapOne(body));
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
  return parseLocationList(unwrapPage(body).items);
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
