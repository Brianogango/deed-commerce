/**
 * The Deed ERP's commerce catalogue (GET /api/public/v1/commerce/products and
 * /products/{id}) turned into the store's listings.
 *
 * - A new product is one listing with stock per collection point.
 * - A refurbished, serial-tracked product becomes one listing per tested unit
 *   (§3: unit listing, "this exact laptop, its passport"). A unit without a
 *   finished bench test (no grade, battery or storage health) isn't listed: the
 *   store only sells Deed-tested renewed laptops with their evidence.
 * - A product with a vendor offer (`vendorOffer`, docs/vendor-offers.md) and no
 *   Deed stock is sold from the vendor: "new_vendor" for a new product,
 *   "vendor_refurbished" for a refurbished one. A new product Deed has in stock
 *   keeps its offer as the fallback for when the stock runs out.
 * - Prices, stock and test results are the ERP's; nothing is invented. Where
 *   the ERP has no value the store needs (a slug, a brand), it's derived from
 *   the ERP's own fields.
 *
 * The output is the raw shape parseProduct() checks, so the same safety rules
 * (masked serials, no unpriced items) apply as for every other ERP reply.
 */

import { epsonInkCode } from "./epson-ink";
import { inspectionChecks } from "../listing-details";
import { keyFeatures } from "@/lib/key-features";
import { technicianName } from "./technician";

export interface ErpCommerceUnit {
  unitId: string;
  serial: string;
  location: string;
  price: number;
  grade: "A" | "B" | "C" | null;
  batteryHealth: number | null;
  storageHealth: number | null;
  checks?: { label: string; result: "pass" | "fail" | "na" | null }[];
  cosmeticNotes?: string[];
  testedAt: string | null;
  specs?: string | null;
  /** untested · in_progress · passed · failed: only a tested unit has a passport to show. */
  testStatus?: string | null;
  technician?: string | null;
  /** This unit's campaign price, when it differs from the product's. */
  dealPrice?: number | null;
  /** What came in with the unit (charger, bag …). */
  accessories?: string[];
  batteryCycles?: number | null;
  /** What the bench installed and checked. */
  installs?: { os?: string | null; osActivated?: boolean | null; drivers?: boolean | null; office?: boolean | null };
  /** Deed Care+ plans sold with this unit. */
  care?: { id: string; name: string; price: number; extraMonths?: number; totalMonths: number; perks?: string[] }[];
}

export interface ErpCommerceItem {
  id: string;
  sku?: string;
  name: string;
  description?: string;
  category: string | null;
  productType: "new" | "refurbished";
  specs?: Record<string, unknown>;
  /** Filter values from the item's spec sheet in the ERP (processor family, generation, memory, storage, screen). */
  facets?: Record<string, unknown> | null;
  price: number;
  /** Units sold in the last 7 days ("Selling fast" on the home page). */
  soldLast7Days?: number | null;
  dealPrice?: number | null;
  /** The campaign the deal price belongs to, while it runs. */
  campaign?: { campaignId?: string; id?: string; name?: string; campaignName?: string; startsAt?: string; endsAt?: string } | null;
  warrantyMonths?: number | null;
  serialTracked: boolean;
  stock: { warehouse?: number; shop?: number; total?: number };
  images?: { url: string; role?: string }[];
  updatedAt: string;
  units?: ErpCommerceUnit[];
  /** The best offer among the ERP's vendors for this product, if any (docs/vendor-offers.md). */
  vendorOffer?: ErpVendorOffer | null;
  /** The same, as the ERP's catalogue sends it today: warranty as an object, the mode, and how many can be ordered in. */
  vendorOption?: {
    price: number; leadTimeDaysMin: number; leadTimeDaysMax: number; leadTimeMinutes?: number; readyToShip?: boolean; orderable: boolean
    warranty?: { months?: number; provider?: string } | null; mode?: "new_vendor" | "vendor_refurbished"; maxQty?: number | null
  } | null;
}

export interface ErpVendorOffer {
  /** KES, excluding VAT: what the customer pays before any VAT they ask for (the ERP adds Deed's margin to the vendor's cost). */
  price: number;
  leadTimeDaysMin: number;
  leadTimeDaysMax: number;
  leadTimeMinutes?: number;
  /** Explicit ERP confirmation that no further supplier stock check is required. */
  readyToShip?: boolean;
  warrantyMonths: number;
  warrantyProvider: "manufacturer" | "vendor";
  warrantyTerms?: string | null;
  /** Vendor-refurbished items: the vendor's own description of the item's condition. */
  conditionNotes?: string | null;
  /** false while the ERP re-checks the offer, or no vendor has a current price or stock: "Ask for a price" (§4). */
  orderable: boolean;
  /** How many can be ordered in; null when the vendor didn't say. */
  maxQty?: number | null;
}

/** The ERP's `vendorOption` read as a `vendorOffer`. */
function offerFromOption(v: ErpCommerceItem["vendorOption"]): ErpVendorOffer | undefined {
  if (!v || typeof v !== "object") return undefined;
  return {
    price: Number(v.price),
    leadTimeMinutes: v.leadTimeMinutes,
    readyToShip: v.readyToShip === true,
    leadTimeDaysMin: Number(v.leadTimeDaysMin),
    leadTimeDaysMax: Number(v.leadTimeDaysMax),
    warrantyMonths: Number(v.warranty?.months) || 0,
    warrantyProvider: v.warranty?.provider === "vendor" ? "vendor" : "manufacturer",
    orderable: v.orderable === true,
    maxQty: typeof v.maxQty === "number" && v.maxQty >= 0 ? Math.floor(v.maxQty) : null,
  };
}

/** GET /campaigns: one campaign set up in the ERP, with where it shows and its posters. */
export interface ErpCampaign {
  campaignId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  live: boolean;
  /** home_banner · top_bar · deals_row · category_strip */
  placements: string[];
  productIds: string[];
  posters?: {
    products?: { productId: string; url: string; width?: number; height?: number }[];
    alt?: string | null;
    link?: string | null;
    wide?: { url: string; width?: number; height?: number } | null;
    phone?: { url: string; width?: number; height?: number } | null;
  } | null;
}

export interface ErpContext {
  erpBase: string;
  departmentOf: (category: string) => string;
  /** The campaign a product is in, from GET /campaigns (fills in what the product's own record leaves out). */
  campaignOf?: (productId: string) => ErpCampaign | undefined;
}

/**
 * The deal price a listing shows: the ERP's dealPrice, below the listing's normal price,
 * with its campaign's name and dates. Without them it isn't shown (§4).
 */
export function campaignPrice(item: ErpCommerceItem, price: number, ctx: ErpContext, dealPrice: number | null | undefined = item.dealPrice) {
  const deal = Number(dealPrice);
  if (!(deal > 0) || !(deal < price)) return undefined;
  const own = item.campaign && typeof item.campaign === "object" ? item.campaign : {};
  const meta = ctx.campaignOf?.(item.id);
  const campaignId = own.campaignId ?? own.id ?? meta?.campaignId;
  const campaignName = (own.name ?? own.campaignName ?? meta?.name)?.trim();
  const startsAt = own.startsAt ?? meta?.startsAt;
  const endsAt = own.endsAt ?? meta?.endsAt;
  if (!campaignId || !campaignName || !startsAt || !endsAt) return undefined;
  return { campaignId, campaignName, dealPrice: deal, referencePrice: price, startsAt, endsAt };
}

export const slugOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

/** A unit listing's id: the ERP product and the unit, so the product page can find both. */
export const UNIT_SEP = "~";
export const unitListingId = (productId: string, unitId: string) => `${productId}${UNIT_SEP}${unitId}`;
export function splitListingId(id: string): { productId: string; unitId?: string } {
  const i = id.indexOf(UNIT_SEP);
  return i < 0 ? { productId: id } : { productId: id.slice(0, i), unitId: id.slice(i + 1) };
}

/** The ERP's collection points (lib/commerce/catalog.ts COMMERCE_LOCATIONS) with the names the store shows. */
export const ERP_LOCATIONS: Record<string, string> = { shop: "Deed shop", warehouse: "Deed warehouse" };

const LABELS: Record<string, string> = { cpu: "Processor", processor: "Processor", ram: "Memory", memory: "Memory", storage: "Storage", ssd: "Storage", hdd: "Storage", screen: "Screen", display: "Screen", os: "Operating system", gpu: "Graphics", graphics: "Graphics", battery: "Battery", batterywarranty: "Battery warranty", weight: "Weight", brand: "Brand", model: "Model", mpn: "Part number", modelnumber: "Model number", sku: "Item code", ean: "Barcode", upc: "Barcode" };
const ATTRIBUTE: Record<string, string> = { Processor: "processor", Memory: "memory", Storage: "storage", Screen: "screen" };

function human(key: string): string {
  const k = key.trim();
  return LABELS[k.toLowerCase()] ?? k.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());
}

// The store shows the brand on its own line, so it isn't repeated among the specifications.
// The rest are the ERP's own bookkeeping (stock unit, tax, pricing group), not facts about the product.
const NOT_SPECS = new Set(["brand", "make", "manufacturer", "unit", "taxratepct", "productkind", "pricingcategoryid", "seedsource", "warrantymonths", "deviceconfig"]);

/** The ERP's structured device facts (specs.deviceConfig) as specifications: processor, memory, storage. */
function deviceSpecs(config: unknown): { label: string; value: string }[] {
  if (!config || typeof config !== "object") return [];
  const c = config as { processor?: unknown; processorGeneration?: unknown; totalRamGb?: unknown; storageType?: unknown; primaryStorageGb?: unknown };
  const out: { label: string; value: string }[] = [];
  const cpu = typeof c.processor === "string" ? c.processor.trim() : "";
  const gen = typeof c.processorGeneration === "string" ? c.processorGeneration.trim() : "";
  if (cpu) out.push({ label: "Processor", value: gen && !cpu.includes(gen) ? `${cpu}, ${gen}` : cpu });
  const ram = Number(c.totalRamGb);
  if (ram > 0) out.push({ label: "Memory", value: `${ram} GB` });
  const gb = Number(c.primaryStorageGb);
  const kind = typeof c.storageType === "string" ? c.storageType.trim() : "";
  if (gb > 0) out.push({ label: "Storage", value: `${gb >= 1000 && gb % 1024 === 0 ? `${gb / 1024} TB` : `${gb} GB`}${kind ? ` ${kind}` : ""}` });
  return out;
}

function specList(specs: Record<string, unknown> | undefined) {
  const own = Object.entries(specs ?? {})
    .filter(([k]) => !NOT_SPECS.has(k.trim().toLowerCase()))
    .filter(([, v]) => (typeof v === "string" && v.trim()) || typeof v === "number" || typeof v === "boolean")
    .map(([k, v]) => ({ label: human(k), value: typeof v === "boolean" ? (v ? "Yes" : "No") : String(v).trim().slice(0, 200) }));
  const device = deviceSpecs(specs?.deviceConfig).filter((d) => !own.some((o) => o.label === d.label));
  return [...device, ...own].slice(0, 30);
}

const FACET_KEYS = ["processor", "generation", "memory", "storage", "screen"] as const;

/** The ERP's filter values, kept to the known keys and short strings; undefined when it sent none. */
export function erpFacets(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const k of FACET_KEYS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, 60);
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Makers the store recognises at the start of a product name, by the lower-case first word (or two),
 * and the product lines that name their maker ("ThinkPad T480" is a Lenovo).
 */
const KNOWN_BRANDS: Record<string, string> = Object.fromEntries(
  [
    "HP", "Dell", "Lenovo", "Apple", "Acer", "Asus", "Microsoft", "Samsung", "Toshiba", "Fujitsu", "MSI", "Huawei", "Xiaomi", "Gigabyte",
    "Epson", "Canon", "Brother", "Kyocera", "Ricoh", "Xerox", "Sharp", "Pantum", "Zebra",
    "Hikvision", "Dahua", "Ezviz", "Uniview", "Imou",
    "TP-Link", "Tenda", "Ubiquiti", "MikroTik", "Cisco", "Netgear", "D-Link", "Ruijie", "Reyee", "Mercusys", "Grandstream", "Yealink", "Aruba", "Starlink", "Fortinet", "Sophos",
    "APC", "Eaton", "Mecer", "Vertiv",
    "Logitech", "Kingston", "SanDisk", "Seagate", "WD", "Crucial", "Transcend", "Lexar", "ADATA", "Samsung", "Intel", "AMD", "Nvidia", "Corsair",
    "Kaspersky", "ESET", "Norton", "McAfee", "Bitdefender", "Avast", "Adobe", "Sage", "QuickBooks",
    "Avita", "Infinix", "Tecno", "Itel", "Chuwi", "Hisense", "Panasonic", "Vention", "Baseus", "Oraimo", "JBL", "Sony", "LG", "Philips", "AOC", "ViewSonic", "BenQ", "Targus", "Anker", "Ugreen", "Orico", "Verbatim", "Synology", "QNAP", "Genius", "Rapoo", "A4Tech", "Redragon", "Havit", "ARZOPA",
  ].map((b) => [b.toLowerCase(), b]),
);
const TWO_WORD_BRANDS: Record<string, string> = { "western digital": "WD", "hewlett packard": "HP", "hewlett-packard": "HP" };
const PRODUCT_LINES: Record<string, string> = {
  thinkpad: "Lenovo", ideapad: "Lenovo", thinkcentre: "Lenovo", thinkbook: "Lenovo", yoga: "Lenovo", legion: "Lenovo",
  elitebook: "HP", probook: "HP", zbook: "HP", elitedesk: "HP", prodesk: "HP", pavilion: "HP", envy: "HP", omen: "HP", spectre: "HP", victus: "HP", laserjet: "HP", deskjet: "HP",
  latitude: "Dell", inspiron: "Dell", vostro: "Dell", precision: "Dell", optiplex: "Dell", xps: "Dell", alienware: "Dell",
  macbook: "Apple", imac: "Apple", ipad: "Apple", surface: "Microsoft", vivobook: "Asus", zenbook: "Asus", aspire: "Acer", travelmate: "Acer",
};

/** The brand the store shows for a product, or "Generic" when it can't tell: never a word that isn't a maker. */
export function brandOf(item: Pick<ErpCommerceItem, "name" | "specs">): string {
  const s = item.specs ?? {};
  const b = [s.brand, s.Brand, s.make, s.manufacturer].find((x) => typeof x === "string" && x.trim()) as string | undefined;
  if (b && !/^(generic|n\/?a|none|other|unbranded|-)$/i.test(b.trim())) return b.trim();
  if (!b && epsonInkCode(item.name)) return "Epson";
  // No brand field: the name's first word, only when it's a maker the store knows ("AFRICAN", "EXTERNAL"
  // or "FLOWER" are not brands, and neither is a size such as 15.6").
  const words = item.name.trim().toLowerCase().split(/[\s/,()]+/).filter(Boolean);
  const first = words[0] ?? "";
  return TWO_WORD_BRANDS[`${first} ${words[1] ?? ""}`] ?? KNOWN_BRANDS[first] ?? PRODUCT_LINES[first] ?? "Generic";
}

/** False for a product whose maker isn't known: the store then shows no brand rather than "Generic". */
export const hasBrand = (p: { brand: string }) => p.brand.trim() !== "" && p.brand !== "Generic";

function base(item: ErpCommerceItem, ctx: ErpContext) {
  const clean = (value: string) => displaySpec(item.name, value);
  const specs = specList(item.specs)
    .map((row) => ({ ...row, value: clean(row.value) }))
    .filter((row) => row.value && clean(row.label));
  const attributes: Record<string, string> = {};
  // The ERP's spec sheet gives the filter values directly; older ERPs send only specs, read here as before.
  const facets = erpFacets(item.facets);
  if (facets) {
    for (const [key, value] of Object.entries(facets)) {
      const cleaned = clean(value);
      if (cleaned) attributes[key] = cleaned;
    }
  } else for (const s of specs) if (ATTRIBUTE[s.label] && !attributes[ATTRIBUTE[s.label]!]) attributes[ATTRIBUTE[s.label]!] = s.value;
  const category = item.category?.trim() || "Other";
  const brand = brandOf(item);
  const computerSpecs = ["Processor", "Memory", "Storage", "Screen"].map((l) => specs.find((s) => s.label === l)?.value).filter((v): v is string => Boolean(v)).slice(0, 3);
  // A monitor's card says size and resolution, a printer's ink tank and colour…: each kind's own first features.
  const own = keyFeatures({ name: clean(item.name), categoryName: category, departmentSlug: ctx.departmentOf(category), description: clean(item.description ?? ""), specs }, 4).map((f) => f.value);
  const keySpecs = own.length ? own : computerSpecs;
  // Items sold in colours (ink bottles, toner, bags) would otherwise show as identical cards: the colour leads.
  const colour = colourOf(item, specs);
  const withColour = (list: string[]) => (colour ? [colour, ...list.filter((v) => v !== colour)] : list);
  return {
    brand,
    brandSlug: slugOf(brand),
    departmentSlug: ctx.departmentOf(category),
    categorySlug: slugOf(category),
    categoryName: category,
    description: clean(item.description ?? "").slice(0, 4000),
    keySpecs: withColour(keySpecs.length ? keySpecs : specs.slice(0, 2).map((s) => s.value)),
    attributes,
    specs,
    inTheBox: [],
    images: (item.images ?? [])
      .filter((i) => typeof i?.url === "string" && i.url)
      .map((i) => ({ url: i.url.startsWith("http") ? i.url : `${ctx.erpBase}${i.url}`, alt: `${item.name}${i.role ? ` · ${i.role}` : ""}` })),
    worksWith: [],
    ...(typeof item.soldLast7Days === "number" && item.soldLast7Days >= 0 ? { soldLast7Days: item.soldLast7Days } : {}),
    updatedAt: item.updatedAt,
  };
}

const COLOUR_WORDS = /\b(black|cyan|magenta|yellow|light cyan|light magenta|red|blue|green|white|grey|gray|silver|gold|pink|purple|tri-?colou?r)\b/i;

/** The item's colour when its name doesn't already say it: the ERP's colour field, else a colour word in its SKU (or, for ink and toner, its description). */
function colourOf(item: ErpCommerceItem, specs: { label: string; value: string }[]): string | undefined {
  const field = specs.find((s) => /^colou?r$/i.test(s.label))?.value;
  const found = field ?? (item.sku ?? "").replace(/[-_]+/g, " ").match(COLOUR_WORDS)?.[0] ?? (/\b(ink|toner|cartridge|ribbon)s?\b/i.test(item.name) ? (item.description ?? "").match(COLOUR_WORDS)?.[0] : undefined);
  if (!found || found.length > 40) return undefined;
  if (item.name.toLowerCase().includes(found.toLowerCase())) return undefined;
  const c = found.trim();
  return c.charAt(0).toUpperCase() + c.slice(1).toLowerCase();
}

/**
 * True when a unit has the bench-test evidence the store shows. Storage health is optional on the
 * ERP's bench (most tests leave it blank), so a unit without it is listed and simply doesn't show it.
 */
export function isListableUnit(u: ErpCommerceUnit): boolean {
  return Boolean(u.grade) && Number.isFinite(Number(u.batteryHealth)) && Number(u.price) > 0;
}

/**
 * Store listings for one ERP item. `units` (from /products/{id}) is needed for
 * refurbished serial-tracked items; without it they produce no listing.
 */
/** An offer the store can show: priced, with a lead time. Anything else is ignored, not guessed. */
function usableOffer(o: ErpVendorOffer | null | undefined): ErpVendorOffer | undefined {
  if (!o || typeof o !== "object") return undefined;
  const min = Number(o.leadTimeDaysMin);
  const max = Number(o.leadTimeDaysMax);
  if (!(Number(o.price) > 0) || !Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) return undefined;
  return o;
}

/**
 * Who stands behind the warranty on an item in Deed's stock. Makers give a year or more on new goods;
 * anything shorter (the ERP's 6-month default, a month on a cable) is Deed's own cover, so Deed is named.
 */
const stockWarranty = (months: number) => ({ months, provider: months > 0 && months < 12 ? ("deed" as const) : ("manufacturer" as const) });

function vendorOptionOf(o: ErpVendorOffer, brand: string) {
  const warranty =
    o.warrantyProvider === "vendor"
      ? { months: Number(o.warrantyMonths) || 0, provider: "vendor", providerName: "Deed", terms: o.warrantyTerms?.trim() || "Claims are handled through Deed." }
      : { months: Number(o.warrantyMonths) || 0, provider: "manufacturer", ...(hasBrand({ brand }) ? { providerName: brand } : {}) };
  // The working-day fallback is independent of an explicit local express window.
  const min = Math.max(1, Math.ceil(Number(o.leadTimeDaysMin)));
  const max = Math.max(min, Math.ceil(Number(o.leadTimeDaysMax)));
  return { price: Number(o.price), leadTimeDaysMin: min, leadTimeDaysMax: max, leadTimeMinutes: o.leadTimeMinutes, ...(o.readyToShip === true ? { readyToShip: true } : {}), warranty, orderable: o.orderable === true, maxQty: o.maxQty ?? null };
}

/** A listing ordered in: no Deed stock; the customer sees a ready date, never the vendor. */
function vendorListing(item: ErpCommerceItem, common: ReturnType<typeof base>, offer: ErpVendorOffer, mode: "new_vendor" | "vendor_refurbished") {
  const vendorOption = vendorOptionOf(offer, common.brand);
  const notes = offer.conditionNotes?.trim();
  return {
    ...common,
    id: item.id,
    slug: `${slugOf(item.name)}-${item.id.slice(0, 6).toLowerCase()}`,
    mode,
    name: displaySpec(item.name, item.name.trim()),
    price: vendorOption.price,
    stock: [],
    attributes: { condition: mode === "vendor_refurbished" ? "Refurbished" : "New", ...common.attributes },
    specs: mode === "vendor_refurbished" && notes ? [...common.specs, { label: "Condition", value: notes.slice(0, 200) }] : common.specs,
    vendorOption,
    warranty: vendorOption.warranty,
  };
}

/**
 * Names as the ERP typed them, with three slips tidied for display: doubled inch marks (21.5""), a stray stock number in front of a
 * model code ("39 TL-WN725N TP-Link…") and the maker's name in the wrong case ("Hp EliteBook").
 * Spelling mistakes ("Kerboard") are left for the ERP to correct: the store doesn't guess words.
 */
export function tidyName(name: string, brand: string): string {
  let s = name.trim().replace(/\s+/g, " ");
  // Spreadsheet-escaped quotes: inch marks typed as "" ('Dell SE2225HM 21.5"" FHD') and a whole name
  // wrapped in quotes by an import. One inch mark is what the name means.
  s = s.replace(/"{2,}/g, '"');
  if (/^".*"$/.test(s) && (s.match(/"/g) ?? []).length === 2) s = s.slice(1, -1).trim();
  s = s.replace(/^\d{1,4}\s+(?=[A-Za-z]*\d*[A-Za-z]+[-\d][\w-]*\b)(?=\S*[A-Za-z])(?=\S*[\d-])/, "");
  if (/[A-Z]/.test(brand) && brand !== "Generic") {
    const re = new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    s = s.replace(re, (m) => (m.toLowerCase() === brand.toLowerCase() ? brand : m));
  }
  return s.replace(/\bthinkpad\b/gi, "ThinkPad").replace(/\bmacbook\b/gi, "MacBook").replace(/\bmaintance\b/gi, "Maintenance");
}

// Keep the original product slug and ERP identifiers. Suppress conflicting
// display claims pending inventory verification, without guessing a substitute.
export function displaySpec(name: string, value: string): string {
  if (/\bMacBook Air\b/i.test(name) && /\bM5\b/i.test(name)) {
    return value.replace(/\b(?:non[- ]?)?touch[- ]?screen\b/gi, "").replace(/\s{2,}/g, " ").trim();
  }
  if (/\bThinkPad X13 Gen 2\b/i.test(name)) {
    return value.replace(/\b12th\s+gen(?:eration)?\b/gi, "").replace(/\s{2,}/g, " ").replace(/^[ ,·]+|[ ,·]+$/g, "");
  }
  return value;
}

export function listingsFor(raw: ErpCommerceItem, ctx: ErpContext): unknown[] {
  const item = { ...raw, name: tidyName(raw.name, brandOf(raw)) };
  const common = base(item, ctx);
  const offer = usableOffer(item.vendorOffer ?? offerFromOption(item.vendorOption));
  if (item.productType === "refurbished") {
    // Refurbished stock the store can't show unit by unit (no serial, no test) isn't listed,
    // unless a vendor offers it: then it's sold as vendor-refurbished, with the vendor's description.
    // A unit's own deal price first; the product's applies to a unit priced at the product's price.
    const renewed = item.serialTracked
      ? (item.units ?? []).filter(isListableUnit).map((u) => {
          const campaign =
            u.dealPrice != null ? campaignPrice(item, u.price, ctx, u.dealPrice) : Number(u.price) === Number(item.price) ? campaignPrice(item, u.price, ctx) : undefined;
          return { ...renewedListing(item, common, u), ...(campaign ? { campaign } : {}) };
        })
      : [];
    if (!renewed.length && offer) return [vendorListing(item, common, offer, "vendor_refurbished")];
    return renewed;
  }
  const deedStock = Number(item.stock?.total) || 0;
  if (deedStock <= 0 && offer) return [vendorListing(item, common, offer, "new_vendor")];
  const campaign = campaignPrice(item, item.price, ctx);
  return [
    {
      ...common,
      id: item.id,
      slug: `${slugOf(item.name)}-${item.id.slice(0, 6).toLowerCase()}`,
      mode: "new_stocked",
      name: displaySpec(item.name, item.name),
      price: item.price,
      stock: Object.entries(ERP_LOCATIONS).map(([locationId, locationName]) => ({ locationId, locationName, quantity: Math.max(0, Number(item.stock?.[locationId as "shop" | "warehouse"]) || 0) })),
      warranty: stockWarranty(item.warrantyMonths ?? 0),
      ...(campaign ? { campaign } : {}),
      // Deed's stock first; the vendor's offer is the second choice on the product page.
      ...(offer ? { vendorOption: vendorOptionOf(offer, common.brand) } : {}),
    },
  ];
}

/** One Deed-tested renewed unit: "this exact laptop, its passport" (§3). */
function renewedListing(item: ErpCommerceItem, common: ReturnType<typeof base>, u: ErpCommerceUnit) {
  const tail = u.serial.replace(/[^0-9a-z]/gi, "").toLowerCase();
  return {
    ...common,
    id: unitListingId(item.id, u.unitId),
    slug: `${slugOf(item.name)}-${tail || u.unitId.slice(0, 6).toLowerCase()}`,
    mode: "deed_renewed",
    name: displaySpec(item.name, u.specs?.trim() ? `${item.name} — ${u.specs.trim()}` : item.name),
    price: u.price,
    stock: [],
    unit: {
      unitId: u.unitId,
      passport: {
        serialMasked: u.serial,
        grade: u.grade,
        testedAt: u.testedAt ?? item.updatedAt,
        technician: technicianName(u.technician),
        batteryHealthPct: Number(u.batteryHealth),
        storageHealthPct: u.storageHealth == null || !Number.isFinite(Number(u.storageHealth)) ? null : Number(u.storageHealth),
        cosmeticNotes: (u.cosmeticNotes ?? []).join("; "),
        ...inspectionChecks([item.name, u.specs].join(" "), u.checks ?? []),
        ...(u.batteryCycles != null && Number.isFinite(Number(u.batteryCycles)) ? { batteryCycles: Number(u.batteryCycles) } : {}),
        ...(Array.isArray(u.accessories) && u.accessories.length ? { inTheBox: u.accessories } : {}),
        ...(u.installs && (u.installs.os || typeof u.installs.osActivated === "boolean" || typeof u.installs.office === "boolean")
          ? {
              software: {
                ...(u.installs.os ? { os: u.installs.os } : {}),
                ...(typeof u.installs.osActivated === "boolean" ? { osActivated: u.installs.osActivated } : {}),
                ...(typeof u.installs.office === "boolean" ? { office: u.installs.office } : {}),
              },
            }
          : {}),
      },
      locationId: u.location,
      locationName: ERP_LOCATIONS[u.location] ?? u.location,
      available: true,
      upgrades: careGroup(u, item.warrantyMonths ?? 6),
      upgradeReadyDays: 1,
    },
    // Deed's own warranty on renewed units (§3); the ERP's figure when it has one.
    warranty: { months: item.warrantyMonths ?? 6, provider: "deed" },
  };
}

/** Deed Care+ on a renewed unit: the standard warranty, then each plan the ERP offers with it. */
function careGroup(u: ErpCommerceUnit, standardMonths: number) {
  const plans = (u.care ?? []).filter((c) => c && typeof c.id === "string" && Number(c.price) > 0 && Number(c.totalMonths) > standardMonths);
  if (!plans.length) return [];
  return [
    {
      id: "care",
      label: "Deed Care+",
      kind: "care",
      options: [
        { id: "care-standard", label: "Standard warranty", priceDelta: 0, included: true, months: standardMonths },
        ...plans.map((c) => ({ id: c.id, label: c.name.replace(/^Deed Care\+\s*/i, "").trim() || c.name, priceDelta: Math.round(Number(c.price)), included: false, months: Number(c.totalMonths), detail: (c.perks ?? []).join(" · ") || undefined })),
      ],
    },
  ];
}

/** Refurbished, serial-tracked items in stock: their units come from /products/{id}. */
export const needsUnits = (item: ErpCommerceItem) => item.productType === "refurbished" && item.serialTracked && (Number(item.stock?.total) || 0) > 0 && !item.units;
