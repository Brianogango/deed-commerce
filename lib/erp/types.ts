/**
 * Shapes the store uses for ERP data (plan §2, §3, §11).
 *
 * These are the store's own types. Every ERP response passes through the
 * parsers in ./parse.ts, which copy only the fields listed here. Anything else
 * the ERP sends (and in particular any Internal or Restricted field such as
 * cost, margin or supplier, §10) is dropped before it reaches a page.
 */

/** The four ways an item reaches the store (§3). */
export type SellingMode =
  | "deed_renewed" // Deed-tested renewed: one exact unit with its passport. Phase 1.
  | "new_stocked" // New, stocked by Deed: quantity per location. Phase 1.
  | "new_vendor" // New, vendor-sourced: vendor confirms before payment. Phase 3.
  | "vendor_refurbished"; // Vendor's own description and warranty, no Deed grade. Phase 3.

/** Only Deed's bench test gives a grade (§3). */
export type Grade = "A" | "B" | "C";

export type WarrantyProvider = "deed" | "manufacturer" | "vendor";

export interface Warranty {
  months: number;
  provider: WarrantyProvider;
  /** Brand name for manufacturer warranties, e.g. "Epson". */
  providerName?: string;
  /** Terms text set in the ERP product form. */
  terms?: string;
}

export interface ProductImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface Spec {
  label: string;
  value: string;
}

export interface InTheBoxItem {
  title: string;
  detail: string;
}

export interface StockAtLocation {
  locationId: string;
  locationName: string;
  quantity: number;
}

/** A live campaign price (§4). The ERP checks validity again at payment. */
export interface CampaignPrice {
  campaignId: string;
  campaignName: string;
  dealPrice: number;
  /** The price charged for at least 28 days before the deal (A1.12). */
  referencePrice: number;
  startsAt: string;
  endsAt: string;
}

export interface PassportCheck {
  name: string;
  passed: boolean;
}

/** The unit passport: what the bench test found on this exact machine (§14.4). */
export interface UnitPassport {
  /** Masked serial, e.g. "••7F2". The full serial never leaves the ERP. */
  serialMasked: string;
  grade: Grade;
  testedAt: string;
  technician: string;
  batteryHealthPct: number;
  batteryRuntimeMinutes?: number;
  /** Null when the bench did not record it (the ERP asks for it but does not require it). */
  storageHealthPct: number | null;
  cosmeticNotes: string;
  checks: PassportCheck[];
  notApplicable?: string[];
  /** Charge cycles the bench read from the battery. */
  batteryCycles?: number;
  /** What comes with this unit (charger, bag …), as the ERP received it. */
  inTheBox?: string[];
  /** What the bench installed: the operating system, whether it is activated, and Office. */
  software?: { os?: string; osActivated?: boolean; office?: boolean };
}

export interface UpgradeOption {
  id: string;
  label: string;
  /** Change from the unit's price in KES. 0 for the fitted part. */
  priceDelta: number;
  /** True for the part the unit has now. */
  included: boolean;
  /** Deed Care+ only: total months of cover with this plan, the standard warranty included. */
  months?: number;
  /** Deed Care+ only: one line on what the plan adds. */
  detail?: string;
}

/** A segmented choice on a renewed unit (§14.4). Incompatible options are never sent. */
export interface UpgradeGroup {
  id: string;
  label: string;
  /**
   * "part": a hardware upgrade, fitted by the workshop (ERP reconfiguration job).
   * "care": Deed Care+, extended cover sold with the unit; nothing is fitted.
   */
  kind: "part" | "care";
  options: UpgradeOption[];
}

/** One sellable renewed unit (§3: unit listing, not graded pools). */
export interface RenewedUnit {
  unitId: string;
  passport: UnitPassport;
  locationId: string;
  locationName: string;
  /** False once the unit is held or sold. */
  available: boolean;
  upgrades: UpgradeGroup[];
  /** Working days an upgrade adds before collection (shown as "Ready tomorrow · after the upgrade"). */
  upgradeReadyDays: number;
}

/**
 * Ordered in when Deed has none, or not enough (§3). The customer sees a ready
 * date, never the vendor. Phase 3.
 */
export interface VendorOption {
  price: number;
  leadTimeDaysMin: number;
  leadTimeDaysMax: number;
  leadTimeMinutes?: number;
  /** Explicit ERP confirmation that no further supplier stock check is required. */
  readyToShip?: boolean;
  warranty: Warranty;
  /** false: no current vendor price or stock, so "Ask for a price" and nothing can be ordered in (§4). */
  orderable: boolean;
  /** How many can be ordered in; null or absent when the vendor didn't say. */
  maxQty?: number | null;
}

export interface Rating {
  average: number;
  count: number;
}

export interface Product {
  id: string;
  slug: string;
  mode: SellingMode;
  name: string;
  brand: string;
  brandSlug: string;
  departmentSlug: string;
  categorySlug: string;
  categoryName: string;
  /** Store description (ERP product form). */
  description: string;
  seoTitle?: string;
  seoDescription?: string;
  /** Two or three short facts for cards, e.g. "Core i5 · 16 GB · 512 GB". */
  keySpecs: string[];
  /** Filterable attributes from the category's attribute schema, e.g. { processor: "Core i5" }. */
  attributes: Record<string, string>;
  specs: Spec[];
  inTheBox: InTheBoxItem[];
  /** Selling price in whole KES, excluding VAT (§4); VAT is added at checkout only on request. */
  price: number;
  campaign?: CampaignPrice;
  /** New, stocked items: quantity per location. Empty for other modes. */
  stock: StockAtLocation[];
  /** Deed-tested renewed items: the one unit this listing sells. */
  unit?: RenewedUnit;
  /** On a list (oneCardPerModel): how many tested units of this model this card stands for, when more than one. */
  unitsOfModel?: number;
  /** On a list: how many different configurations (memory, storage …) those units come in, when more than one. */
  configsOfModel?: number;
  /** On a list: this card stands for one item in several colours or lengths (lib/choices.ts). */
  choices?: { by: "colour" | "length" | "both"; count: number; name: string; colours: string[]; from: boolean };
  vendorOption?: VendorOption;
  warranty: Warranty;
  images: ProductImage[];
  rating?: Rating;
  /** Units sold in the last 7 days, when the ERP sends it ("Selling fast"; never estimated). */
  soldLast7Days?: number;
  /** Ids of compatible products ("Works with", A1.8). */
  worksWith: string[];
  /** Ids of in-stock accessories the ERP suggests adding to this order ("Add to your order"). */
  addOnIds: string[];
  updatedAt: string;
}

export type MenuDepartmentKind = "products" | "services";

export interface MenuCategory {
  slug: string;
  name: string;
  count: number;
}

export interface MenuFeature {
  eyebrow: string;
  title: string;
  href: string;
  cta: string;
}

/** A heading inside a department (e.g. "Printer ink & toner") with its categories as links. */
export interface MenuGroup {
  name: string;
  count: number;
  /** Links under the heading; empty when the heading is the only link. */
  categories: MenuCategory[];
}

/** A department in the Shop menu (ERP → Settings → Online store, A6.0). */
export interface MenuDepartment {
  slug: string;
  name: string;
  /** Short name for the header bar, e.g. "Printers" for "Printers & scanners". */
  navLabel: string;
  /** Has its own button in the header bar; the rest are reached from All categories. */
  inBar: boolean;
  /** Group headings with their categories (department → group → sub-links). */
  groups: MenuGroup[];
  /** Font Awesome 6 Free icon name, e.g. "laptop". */
  icon: string;
  kind: MenuDepartmentKind;
  /** Short line under the department title, e.g. "Cameras, recorders and alarms". */
  blurb: string;
  count: number;
  categories: MenuCategory[];
  featured?: MenuFeature;
  /** The brands the department sells, most items first, with the logo from ERP → Inventory → Brands (newer ERPs). */
  brands?: MenuBrand[];
}

export interface MenuBrand {
  name: string;
  count: number;
  /** Absolute logo address, or absent. */
  logo?: string;
}

export interface Menu {
  departments: MenuDepartment[];
}

export interface OpeningHours {
  /** "Mon–Fri", "Sat", "Sun" */
  days: string;
  /** "08:30–18:00" or "Closed" */
  hours: string;
}

/** A collection point (GET /locations, Phase 1). */
export interface Location {
  id: string;
  name: string;
  kind: "shop" | "xpress";
  address: string;
  town: string;
  lat: number;
  lng: number;
  hours: OpeningHours[];
}

/** POST /leads: an IT-service or business quote request (§13), or a Deed Xpress agent's referral (A5.6). */
export interface LeadRequest {
  kind: "it_service" | "business" | "agent_referral";
  /** Agent referrals: the referral fee is paid when the lead becomes a paid sale. */
  agentId?: string;
  serviceType: string;
  company?: string;
  contactName: string;
  phone: string;
  email?: string;
  sites?: number;
  devices?: number;
  details: string;
  preferredDate?: string;
  /** Page the request came from, for the CRM. */
  source: string;
}

export interface LeadResult {
  reference: string;
}
