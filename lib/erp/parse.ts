/**
 * Whitelist parsers for ERP responses.
 *
 * Each parser builds a fresh object from named fields only. Nothing is spread
 * or passed through, so a field the store doesn't know about can never reach
 * a page, the HTML, llms.txt or structured data. This is how the store keeps
 * the rule in §10: the commerce API never returns Internal or Restricted data,
 * and if it ever did, the store would still not show it.
 */
import { technicianName } from "./technician";
import type {
  CampaignPrice,
  Grade,
  InTheBoxItem,
  Location,
  Menu,
  MenuCategory,
  MenuDepartment,
  MenuBrand,
  MenuFeature,
  MenuGroup,
  OpeningHours,
  PassportCheck,
  Product,
  ProductImage,
  Rating,
  RenewedUnit,
  SellingMode,
  Spec,
  StockAtLocation,
  UnitPassport,
  UpgradeGroup,
  UpgradeOption,
  VendorOption,
  Warranty,
  WarrantyProvider,
} from "./types";

export class ErpDataError extends Error {
  constructor(path: string, problem: string) {
    super(`ERP data at ${path}: ${problem}`);
    this.name = "ErpDataError";
  }
}

type Obj = Record<string, unknown>;

function obj(v: unknown, path: string): Obj {
  if (v === null || typeof v !== "object" || Array.isArray(v)) throw new ErpDataError(path, "expected an object");
  return v as Obj;
}

function arr(v: unknown, path: string): unknown[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ErpDataError(path, "expected a list");
  return v;
}

function str(o: Obj, key: string, path: string): string {
  const v = o[key];
  if (typeof v !== "string" || v.length === 0) throw new ErpDataError(`${path}.${key}`, "expected text");
  return v;
}

function optStr(o: Obj, key: string): string | undefined {
  const v = o[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function num(o: Obj, key: string, path: string): number {
  const v = o[key];
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) throw new ErpDataError(`${path}.${key}`, "expected a number");
  return n;
}

function optNum(o: Obj, key: string): number | undefined {
  const v = o[key];
  const n = typeof v === "string" && v !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

function bool(o: Obj, key: string, fallback: boolean): boolean {
  const v = o[key];
  return typeof v === "boolean" ? v : fallback;
}

function oneOf<T extends string>(o: Obj, key: string, allowed: readonly T[], path: string): T {
  const v = o[key];
  if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) {
    throw new ErpDataError(`${path}.${key}`, `expected one of ${allowed.join(", ")}`);
  }
  return v as T;
}

/** Prices are whole shillings, excluding VAT (added at checkout only on request). */
function price(o: Obj, key: string, path: string): number {
  const n = num(o, key, path);
  if (n <= 0) throw new ErpDataError(`${path}.${key}`, "price must be above zero");
  return Math.round(n);
}

const SELLING_MODES = ["deed_renewed", "new_stocked", "new_vendor", "vendor_refurbished"] as const;
const GRADES = ["A", "B", "C"] as const;
const PROVIDERS = ["deed", "manufacturer", "vendor"] as const;

function parseWarranty(v: unknown, path: string): Warranty {
  const o = obj(v, path);
  return {
    months: num(o, "months", path),
    provider: oneOf<WarrantyProvider>(o, "provider", PROVIDERS, path),
    providerName: optStr(o, "providerName"),
    terms: optStr(o, "terms"),
  };
}

function parseImage(v: unknown, path: string): ProductImage {
  const o = obj(v, path);
  return {
    url: str(o, "url", path),
    alt: optStr(o, "alt") ?? "",
    width: optNum(o, "width") ?? 1000,
    height: optNum(o, "height") ?? 800,
  };
}

function parseSpec(v: unknown, path: string): Spec {
  const o = obj(v, path);
  return { label: str(o, "label", path), value: str(o, "value", path) };
}

function parseBoxItem(v: unknown, path: string): InTheBoxItem {
  const o = obj(v, path);
  return { title: str(o, "title", path), detail: optStr(o, "detail") ?? "" };
}

function parseStock(v: unknown, path: string): StockAtLocation {
  const o = obj(v, path);
  return {
    locationId: str(o, "locationId", path),
    locationName: str(o, "locationName", path),
    quantity: Math.max(0, Math.floor(num(o, "quantity", path))),
  };
}

function parseCampaign(v: unknown, path: string): CampaignPrice | undefined {
  if (v === undefined || v === null) return undefined;
  const o = obj(v, path);
  const campaign: CampaignPrice = {
    campaignId: str(o, "campaignId", path),
    campaignName: str(o, "campaignName", path),
    dealPrice: price(o, "dealPrice", path),
    referencePrice: price(o, "referencePrice", path),
    startsAt: str(o, "startsAt", path),
    endsAt: str(o, "endsAt", path),
  };
  // A deal that isn't below its reference price isn't a deal; don't show a struck price.
  if (campaign.dealPrice >= campaign.referencePrice) return undefined;
  return campaign;
}

function parseCheck(v: unknown, path: string): PassportCheck {
  const o = obj(v, path);
  return { name: str(o, "name", path), passed: bool(o, "passed", false) };
}

function parsePassport(v: unknown, path: string): UnitPassport {
  const o = obj(v, path);
  const serialMasked = str(o, "serialMasked", path);
  // Defence in depth: only the last few characters of a serial are public (§10).
  const visible = serialMasked.replace(/[•*·.\s]/g, "");
  if (visible.length > 4) throw new ErpDataError(`${path}.serialMasked`, "serial is not masked");
  return {
    serialMasked: `••${visible}`,
    grade: oneOf<Grade>(o, "grade", GRADES, path),
    testedAt: str(o, "testedAt", path),
    technician: technicianName(str(o, "technician", path)),
    batteryHealthPct: num(o, "batteryHealthPct", path),
    batteryRuntimeMinutes: optNum(o, "batteryRuntimeMinutes"),
    storageHealthPct: optNum(o, "storageHealthPct") ?? null,
    cosmeticNotes: optStr(o, "cosmeticNotes") ?? "",
    ...(Array.isArray(o.notApplicable) ? { notApplicable: o.notApplicable.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 30).map(x => x.slice(0, 100)) } : {}),
    checks: arr(o.checks, `${path}.checks`).map((c, i) => parseCheck(c, `${path}.checks[${i}]`)),
    ...passportExtras(o),
  };
}

/** Optional unit details from the ERP's inventory: battery cycles, what's in the box, installed software. */
function passportExtras(o: Obj): Pick<UnitPassport, "batteryCycles" | "inTheBox" | "software"> {
  const out: Pick<UnitPassport, "batteryCycles" | "inTheBox" | "software"> = {};
  const cycles = optNum(o, "batteryCycles");
  if (cycles !== undefined && cycles >= 0) out.batteryCycles = Math.round(cycles);
  if (Array.isArray(o.inTheBox)) {
    const items = o.inTheBox.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim().slice(0, 60)).slice(0, 12);
    if (items.length) out.inTheBox = items;
  }
  const sw = o.software && typeof o.software === "object" && !Array.isArray(o.software) ? (o.software as Obj) : null;
  if (sw) {
    const os = optStr(sw, "os")?.trim().slice(0, 60);
    const software = {
      ...(os ? { os } : {}),
      ...(typeof sw.osActivated === "boolean" ? { osActivated: sw.osActivated } : {}),
      ...(typeof sw.office === "boolean" ? { office: sw.office } : {}),
    };
    if (Object.keys(software).length) out.software = software;
  }
  return out;
}

function parseUpgradeOption(v: unknown, path: string): UpgradeOption {
  const o = obj(v, path);
  return {
    id: str(o, "id", path),
    label: str(o, "label", path),
    priceDelta: Math.round(num(o, "priceDelta", path)),
    included: bool(o, "included", false),
    months: optNum(o, "months"),
    detail: optStr(o, "detail"),
  };
}

function parseUpgradeGroup(v: unknown, path: string): UpgradeGroup {
  const o = obj(v, path);
  const options = arr(o.options, `${path}.options`).map((x, i) => parseUpgradeOption(x, `${path}.options[${i}]`));
  if (options.filter((x) => x.included).length !== 1) {
    throw new ErpDataError(`${path}.options`, "exactly one option must be the fitted part");
  }
  return { id: str(o, "id", path), label: str(o, "label", path), kind: o.kind === "care" ? "care" : "part", options };
}

function parseUnit(v: unknown, path: string): RenewedUnit {
  const o = obj(v, path);
  return {
    unitId: str(o, "unitId", path),
    passport: parsePassport(o.passport, `${path}.passport`),
    locationId: str(o, "locationId", path),
    locationName: str(o, "locationName", path),
    available: bool(o, "available", false),
    upgrades: arr(o.upgrades, `${path}.upgrades`).map((g, i) => parseUpgradeGroup(g, `${path}.upgrades[${i}]`)),
    upgradeReadyDays: optNum(o, "upgradeReadyDays") ?? 1,
  };
}

function parseVendorOption(v: unknown, path: string): VendorOption | undefined {
  if (v === undefined || v === null) return undefined;
  const o = obj(v, path);
  return {
    price: price(o, "price", path),
    leadTimeDaysMin: num(o, "leadTimeDaysMin", path),
    leadTimeDaysMax: num(o, "leadTimeDaysMax", path),
    ...(o.readyToShip === true ? { readyToShip: true } : {}),
    leadTimeMinutes: o.leadTimeMinutes === undefined ? undefined : typeof o.leadTimeMinutes === "number" ? o.leadTimeMinutes : 0,
    warranty: parseWarranty(o.warranty, `${path}.warranty`),
    orderable: bool(o, "orderable", false),
    maxQty: typeof o.maxQty === "number" && Number.isFinite(o.maxQty) && o.maxQty >= 0 ? Math.floor(o.maxQty) : null,
  };
}

function parseRating(v: unknown, path: string): Rating | undefined {
  if (v === undefined || v === null) return undefined;
  const o = obj(v, path);
  const count = Math.floor(num(o, "count", path));
  // Verified reviews only; a rating with no reviews behind it is not shown (§17).
  if (count < 1) return undefined;
  return { average: Math.round(num(o, "average", path) * 10) / 10, count };
}

function parseAttributes(v: unknown, path: string): Record<string, string> {
  if (v === undefined || v === null) return {};
  const o = obj(v, path);
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(o)) {
    if (typeof val === "string" && val) out[k] = val;
    else if (typeof val === "number") out[k] = String(val);
  }
  return out;
}

export function parseProduct(v: unknown, path = "product"): Product {
  const o = obj(v, path);
  const mode = oneOf<SellingMode>(o, "mode", SELLING_MODES, path);
  const unit = o.unit === undefined || o.unit === null ? undefined : parseUnit(o.unit, `${path}.unit`);
  if (mode === "deed_renewed" && !unit) throw new ErpDataError(`${path}.unit`, "a renewed listing needs its unit");
  if (mode !== "deed_renewed" && unit) throw new ErpDataError(`${path}.unit`, "only Deed-tested renewed listings carry a unit");

  return {
    id: str(o, "id", path),
    slug: str(o, "slug", path),
    mode,
    name: str(o, "name", path),
    brand: str(o, "brand", path),
    brandSlug: str(o, "brandSlug", path),
    departmentSlug: str(o, "departmentSlug", path),
    categorySlug: str(o, "categorySlug", path),
    categoryName: str(o, "categoryName", path),
    description: optStr(o, "description") ?? "",
    seoTitle: optStr(o, "seoTitle"),
    seoDescription: optStr(o, "seoDescription"),
    keySpecs: arr(o.keySpecs, `${path}.keySpecs`).filter((s): s is string => typeof s === "string"),
    attributes: parseAttributes(o.attributes, `${path}.attributes`),
    specs: arr(o.specs, `${path}.specs`).map((s, i) => parseSpec(s, `${path}.specs[${i}]`)),
    inTheBox: arr(o.inTheBox, `${path}.inTheBox`).map((s, i) => parseBoxItem(s, `${path}.inTheBox[${i}]`)),
    price: price(o, "price", path),
    campaign: parseCampaign(o.campaign, `${path}.campaign`),
    stock: arr(o.stock, `${path}.stock`).map((s, i) => parseStock(s, `${path}.stock[${i}]`)),
    unit,
    vendorOption: parseVendorOption(o.vendorOption, `${path}.vendorOption`),
    warranty: parseWarranty(o.warranty, `${path}.warranty`),
    images: arr(o.images, `${path}.images`).map((s, i) => parseImage(s, `${path}.images[${i}]`)),
    rating: parseRating(o.rating, `${path}.rating`),
    soldLast7Days: optNum(o, "soldLast7Days"),
    worksWith: arr(o.worksWith, `${path}.worksWith`).filter((s): s is string => typeof s === "string"),
    addOnIds: Array.isArray(o.addOnIds) ? o.addOnIds.filter((s): s is string => typeof s === "string") : [],
    updatedAt: str(o, "updatedAt", path),
  };
}

/**
 * Parses a product list. One bad product is logged and skipped so it can't
 * take the whole catalogue down; it simply doesn't appear until the ERP fixes it.
 */
export function parseProductList(v: unknown): Product[] {
  const items = arr(v, "products");
  const out: Product[] = [];
  items.forEach((item, i) => {
    try {
      out.push(parseProduct(item, `products[${i}]`));
    } catch (err) {
      console.error(`[erp] skipped a product: ${(err as Error).message}`);
    }
  });
  return out;
}

const slugOf = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The ERP's menu uses id / label / items; older payloads and the sample use slug / name / count. Both are read. */
function parseMenuCategory(v: unknown, path: string): MenuCategory {
  const o = obj(v, path);
  const name = optStr(o, "name") ?? str(o, "label", path);
  return { slug: optStr(o, "slug") ?? slugOf(name), name, count: optNum(o, "count") ?? optNum(o, "items") ?? 0 };
}

function parseMenuGroup(v: unknown, path: string): MenuGroup {
  const o = obj(v, path);
  const name = optStr(o, "name") ?? str(o, "label", path);
  const categories = arr(o.categories, `${path}.categories`).map((c, i) => parseMenuCategory(c, `${path}.categories[${i}]`));
  return { name, count: optNum(o, "count") ?? optNum(o, "items") ?? categories.reduce((n, c) => n + c.count, 0), categories };
}

/** Departments in the header bar when the ERP doesn't say (older ERP versions). */
export const DEFAULT_BAR = 6;

function parseMenuFeature(v: unknown, path: string): MenuFeature | undefined {
  if (v === undefined || v === null) return undefined;
  const o = obj(v, path);
  return {
    eyebrow: str(o, "eyebrow", path),
    title: str(o, "title", path),
    href: str(o, "href", path),
    cta: optStr(o, "cta") ?? "See more",
  };
}

function parseDepartment(v: unknown, path: string, index: number): MenuDepartment {
  const o = obj(v, path);
  const name = optStr(o, "name") ?? str(o, "label", path);
  const categories = arr(o.categories, `${path}.categories`).map((c, i) => parseMenuCategory(c, `${path}.categories[${i}]`));
  const groups = arr(o.groups, `${path}.groups`).map((g, i) => parseMenuGroup(g, `${path}.groups[${i}]`));
  const count = optNum(o, "count") ?? optNum(o, "items") ?? 0;
  return {
    slug: optStr(o, "slug") ?? optStr(o, "id") ?? str(o, "slug", path),
    name,
    navLabel: optStr(o, "navLabel") ?? name,
    inBar: bool(o, "inBar", index < DEFAULT_BAR),
    icon: optStr(o, "icon") ?? "store",
    kind: oneOf(o, "kind", ["products", "services"] as const, path),
    blurb: optStr(o, "blurb") ?? "",
    count,
    // An older menu without groups shows its categories under one heading.
    groups: groups.length ? groups : categories.length ? [{ name, count, categories }] : [],
    categories,
    featured: parseMenuFeature(o.featured, `${path}.featured`),
    brands: parseMenuBrands(o.brands),
  };
}

/** Brands on a department (newer ERPs): bad entries are dropped rather than failing the menu. A logo on the ERP is made absolute. */
function parseMenuBrands(v: unknown): MenuBrand[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const base = (process.env.ERP_BASE_URL ?? "").replace(/\/+$/, "");
  const out: MenuBrand[] = [];
  for (const b of v.slice(0, 12)) {
    if (!b || typeof b !== "object") continue;
    const o = b as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name.trim() : "";
    if (!name) continue;
    const count = typeof o.items === "number" ? o.items : typeof o.count === "number" ? o.count : 0;
    const raw = typeof o.logo === "string" ? o.logo.trim() : "";
    const logo = /^https:\/\//.test(raw) ? raw : raw.startsWith("/") && base ? `${base}${raw}` : undefined;
    out.push({ name, count, ...(logo ? { logo } : {}) });
  }
  return out;
}

export function parseMenu(v: unknown): Menu {
  const o = obj(v, "menu");
  return {
    departments: arr(o.departments, "menu.departments").map((d, i) => parseDepartment(d, `menu.departments[${i}]`, i)),
  };
}

function parseHours(v: unknown, path: string): OpeningHours {
  const o = obj(v, path);
  return { days: str(o, "days", path), hours: str(o, "hours", path) };
}

export function parseLocation(v: unknown, path = "location"): Location {
  const o = obj(v, path);
  return {
    id: str(o, "id", path),
    name: str(o, "name", path),
    kind: oneOf(o, "kind", ["shop", "xpress"] as const, path),
    address: str(o, "address", path),
    town: str(o, "town", path),
    lat: num(o, "lat", path),
    lng: num(o, "lng", path),
    hours: arr(o.hours, `${path}.hours`).map((h, i) => parseHours(h, `${path}.hours[${i}]`)),
  };
}

/**
 * One point the ERP sends half filled in (an Xpress agent's point with no town, say) is left out and logged;
 * it never takes the shop and the other points out of checkout with it.
 */
export function parseLocationList(v: unknown): Location[] {
  return arr(v, "locations").flatMap((l, i) => {
    try {
      return [parseLocation(l, `locations[${i}]`)];
    } catch (err) {
      if (!(err instanceof ErpDataError)) throw err;
      console.error(`[erp] collection point skipped: ${err.message}`);
      return [];
    }
  });
}
