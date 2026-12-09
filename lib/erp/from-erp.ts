/**
 * The Deed ERP's commerce catalogue (GET /api/public/v1/commerce/products and
 * /products/{id}) turned into the store's listings.
 *
 * - A new product is one listing with stock per collection point.
 * - A refurbished, serial-tracked product becomes one listing per tested unit
 *   (§3: unit listing, "this exact laptop, its passport"). A unit without a
 *   finished bench test (no grade, battery or storage health) isn't listed: the
 *   store only sells Deed-tested renewed laptops with their evidence.
 * - Prices, stock and test results are the ERP's; nothing is invented. Where
 *   the ERP has no value the store needs (a slug, a brand), it's derived from
 *   the ERP's own fields.
 *
 * The output is the raw shape parseProduct() checks, so the same safety rules
 * (masked serials, no unpriced items) apply as for every other ERP reply.
 */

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
  /** The ERP's own word on the bench test; only "tested" units are sold. */
  testStatus?: "tested" | "on_bench" | "untested";
  /** First name of the technician who signed the test off. */
  technician?: string | null;
  batteryCycles?: number | null;
  /** The unit's price during a campaign (the same saving as the product's deal). */
  dealPrice?: number | null;
  /** Deed Care+ plans for this unit, priced on its own price (`careId` on the hold line). */
  care?: ErpCareOption[];
}

export interface ErpCareOption { id: string; name?: string; price: number; extraMonths?: number; totalMonths: number; perks?: string[] }

export interface ErpCampaign { campaignId: string; campaignName: string; dealPrice: number; referencePrice: number; startsAt: string; endsAt: string }

export interface ErpVendorOption {
  price: number;
  leadTimeDaysMin: number;
  leadTimeDaysMax: number;
  warranty: { months: number; provider: "manufacturer" | "vendor" | "deed" };
  orderable: boolean;
  mode: "new_vendor" | "vendor_refurbished";
}

export interface ErpCommerceItem {
  id: string;
  sku?: string;
  name: string;
  description?: string;
  category: string | null;
  productType: "new" | "refurbished";
  specs?: Record<string, unknown>;
  price: number;
  dealPrice?: number | null;
  /** The live campaign behind dealPrice (E-commerce → Promotions in the ERP). */
  campaign?: ErpCampaign | null;
  /** "vendor": Deed doesn't stock it; a supplier's offer sets the price (vendorOption). */
  sourcing?: "stock" | "vendor";
  vendorOption?: ErpVendorOption | null;
  warrantyMonths?: number | null;
  serialTracked: boolean;
  stock: { warehouse?: number; shop?: number; total?: number };
  images?: { url: string; role?: string }[];
  updatedAt: string;
  units?: ErpCommerceUnit[];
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

const LABELS: Record<string, string> = { cpu: "Processor", processor: "Processor", ram: "Memory", memory: "Memory", storage: "Storage", ssd: "Storage", hdd: "Storage", screen: "Screen", display: "Screen", os: "Operating system", gpu: "Graphics", graphics: "Graphics", battery: "Battery", weight: "Weight", brand: "Brand", model: "Model" };
const ATTRIBUTE: Record<string, string> = { Processor: "processor", Memory: "memory", Storage: "storage", Screen: "screen" };

function human(key: string): string {
  const k = key.trim();
  return LABELS[k.toLowerCase()] ?? k.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase());
}

// The store shows the brand on its own line, so it isn't repeated among the specifications.
const NOT_SPECS = new Set(["brand", "make", "manufacturer"]);

function specList(specs: Record<string, unknown> | undefined) {
  return Object.entries(specs ?? {})
    .filter(([k]) => !NOT_SPECS.has(k.trim().toLowerCase()))
    .filter(([, v]) => (typeof v === "string" && v.trim()) || typeof v === "number" || typeof v === "boolean")
    .map(([k, v]) => ({ label: human(k), value: typeof v === "boolean" ? (v ? "Yes" : "No") : String(v).trim().slice(0, 200) }))
    .slice(0, 30);
}

function brandOf(item: ErpCommerceItem): string {
  const s = item.specs ?? {};
  const b = [s.brand, s.Brand, s.make, s.manufacturer].find((x) => typeof x === "string" && x.trim()) as string | undefined;
  return (b ?? item.name.split(/\s+/)[0] ?? "Deed").trim();
}

function base(item: ErpCommerceItem, ctx: { erpBase: string; departmentOf: (category: string) => string }) {
  const specs = specList(item.specs);
  const attributes: Record<string, string> = {};
  for (const s of specs) if (ATTRIBUTE[s.label] && !attributes[ATTRIBUTE[s.label]!]) attributes[ATTRIBUTE[s.label]!] = s.value;
  const category = item.category?.trim() || "Other";
  const brand = brandOf(item);
  const keySpecs = ["Processor", "Memory", "Storage", "Screen"].map((l) => specs.find((s) => s.label === l)?.value).filter((v): v is string => Boolean(v)).slice(0, 3);
  return {
    brand,
    brandSlug: slugOf(brand),
    departmentSlug: ctx.departmentOf(category),
    categorySlug: slugOf(category),
    categoryName: category,
    description: (item.description ?? "").slice(0, 4000),
    keySpecs: keySpecs.length ? keySpecs : specs.slice(0, 2).map((s) => s.value),
    attributes,
    specs,
    inTheBox: [],
    images: (item.images ?? [])
      .filter((i) => typeof i?.url === "string" && i.url)
      .map((i) => ({ url: i.url.startsWith("http") ? i.url : `${ctx.erpBase}${i.url}`, alt: `${item.name}${i.role ? ` · ${i.role}` : ""}` })),
    worksWith: [],
    updatedAt: item.updatedAt,
  };
}

/** True when a unit has the bench-test evidence the store shows. */
export function isListableUnit(u: ErpCommerceUnit): boolean {
  if (u.testStatus && u.testStatus !== "tested") return false;
  return Boolean(u.grade) && Number.isFinite(Number(u.batteryHealth)) && Number.isFinite(Number(u.storageHealth)) && Number(u.price) > 0;
}

/** The deal on a product, or on one unit (its own price less the same saving). */
function campaignFor(item: ErpCommerceItem, price: number, dealPrice: number | null | undefined) {
  const c = item.campaign;
  if (!c || !dealPrice || !(dealPrice < price)) return undefined;
  return { campaignId: c.campaignId, campaignName: c.campaignName, dealPrice, referencePrice: price, startsAt: c.startsAt, endsAt: c.endsAt };
}

/** The supplier choice in the store's shape (no `mode`: the listing carries it). */
function vendorChoice(v: ErpVendorOption) {
  return { price: v.price, leadTimeDaysMin: v.leadTimeDaysMin, leadTimeDaysMax: v.leadTimeDaysMax, warranty: v.warranty, orderable: v.orderable };
}

/** Care option ids carry this prefix, so the hold can send them to the ERP as `careId`. */
export const CARE_PREFIX = "care:";

/** Deed Care+ on a renewed unit, as the product page's segmented choice. */
function careGroup(u: ErpCommerceUnit, baseMonths: number) {
  const plans = (u.care ?? []).filter((c) => c && typeof c.id === "string" && Number(c.price) > 0);
  if (!plans.length) return [];
  return [{
    id: "care",
    label: "Deed Care+",
    kind: "care",
    options: [
      { id: `${CARE_PREFIX}none`, label: "None", priceDelta: 0, included: true, months: baseMonths, detail: `The standard ${baseMonths}-month Deed warranty.` },
      ...plans.map((c) => ({ id: `${CARE_PREFIX}${c.id}`, label: c.name ?? "Deed Care+", priceDelta: Math.round(c.price), included: false, months: c.totalMonths, detail: c.perks?.[0] })),
    ],
  }];
}

/**
 * Store listings for one ERP item. `units` (from /products/{id}) is needed for
 * refurbished serial-tracked items; without it they produce no listing.
 */
export function listingsFor(item: ErpCommerceItem, ctx: { erpBase: string; departmentOf: (category: string) => string }): unknown[] {
  const common = base(item, ctx);
  // Not stocked: a supplier's offer sets the price; the customer orders, Deed confirms, then they pay.
  if (item.sourcing === "vendor") {
    const v = item.vendorOption;
    if (!v) return [];
    return [{
      ...common,
      id: item.id,
      slug: `${slugOf(item.name)}-${item.id.slice(0, 6).toLowerCase()}`,
      mode: v.mode === "vendor_refurbished" ? "vendor_refurbished" : "new_vendor",
      name: item.name,
      price: v.price,
      stock: [],
      vendorOption: vendorChoice(v),
      warranty: v.warranty,
    }];
  }
  if (item.productType === "refurbished") {
    // Refurbished stock the store can't show unit by unit (no serial, no test) isn't listed.
    if (!item.serialTracked) return [];
    return (item.units ?? []).filter(isListableUnit).map((u) => {
      const tail = u.serial.replace(/[^0-9a-z]/gi, "").toLowerCase();
      return {
        ...common,
        id: unitListingId(item.id, u.unitId),
        slug: `${slugOf(item.name)}-${tail || u.unitId.slice(0, 6).toLowerCase()}`,
        mode: "deed_renewed",
        name: u.specs?.trim() ? `${item.name} — ${u.specs.trim()}` : item.name,
        price: u.price,
        campaign: campaignFor(item, u.price, u.dealPrice),
        stock: [],
        unit: {
          unitId: u.unitId,
          passport: {
            serialMasked: u.serial,
            grade: u.grade,
            testedAt: u.testedAt ?? item.updatedAt,
            technician: u.technician?.trim() || "Deed workshop",
            ...(Number(u.batteryCycles) >= 0 && u.batteryCycles !== null && u.batteryCycles !== undefined ? { batteryCycles: Number(u.batteryCycles) } : {}),
            batteryHealthPct: Number(u.batteryHealth),
            storageHealthPct: Number(u.storageHealth),
            cosmeticNotes: (u.cosmeticNotes ?? []).join("; "),
            checks: (u.checks ?? []).filter((c) => c.result === "pass" || c.result === "fail").map((c) => ({ name: c.label, passed: c.result === "pass" })),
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
    });
  }
  return [
    {
      ...common,
      id: item.id,
      slug: `${slugOf(item.name)}-${item.id.slice(0, 6).toLowerCase()}`,
      mode: "new_stocked",
      name: item.name,
      price: item.price,
      campaign: campaignFor(item, item.price, item.dealPrice),
      // Also on order from a supplier (shown second, A2.8) when Deed's own stock runs out.
      ...(item.vendorOption ? { vendorOption: vendorChoice(item.vendorOption) } : {}),
      stock: Object.entries(ERP_LOCATIONS).map(([locationId, locationName]) => ({ locationId, locationName, quantity: Math.max(0, Number(item.stock?.[locationId as "shop" | "warehouse"]) || 0) })),
      warranty: { months: item.warrantyMonths ?? 0, provider: "manufacturer" },
    },
  ];
}

/** Refurbished, serial-tracked items in stock: their units come from /products/{id}. */
export const needsUnits = (item: ErpCommerceItem) => item.productType === "refurbished" && item.serialTracked && (Number(item.stock?.total) || 0) > 0 && !item.units;
