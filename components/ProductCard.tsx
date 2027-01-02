import { missingKeyboard } from "@/lib/listing-details";
import { displayImages, isStandin } from "@/lib/standin";
import { hasBrand } from "@/lib/erp/from-erp";

import { activeCampaign, availability, conditionLabel, discountPct, modelName, productHref } from "@/lib/catalog";
import { choiceCount, swatch } from "@/lib/choices";
import type { Product } from "@/lib/erp/types";
import { getRequestLang } from "@/lib/i18n/request";

import { formatKes } from "@/lib/format";
import { CURRENT_PHASE } from "@/lib/site";

import { type CardData, CardView } from "./CardView";
import { iconOf } from "./Icon";
import { noPhotoIcon } from "./ProductImage";


/**
 * Product card (§14.4): white photo well (deal % top-left, condition top-right,
 * save heart) · brand and rating · name (two lines) · key specs · price with the
 * struck price on a deal · quick add · "excl. VAT" and the stock line.
 * The grade is on the product page, not the card. No monthly prices.
 *
 * Quick add (Phase 2) puts the item in the cart with its standard build;
 * upgrades are chosen on the product page.
 */
/** Why a card is on a shelf ("Bought 9 times this week", "Only 2 left"): always from real data. */
export interface CardNote {
  text: string;
  tone: "info" | "warning";
}

export function ProductCard({ product, priority, now, note, prefetch }: { product: Product; priority?: boolean; now?: number; note?: CardNote; prefetch?: false }) {
  return <CardView c={cardData(product, { priority, now, note })} prefetch={prefetch} />;
}

/** The facts one card shows, in the page's language (components/CardView.tsx draws them). */
export function cardData(product: Product, { priority, now, note }: { priority?: boolean; now?: number; note?: CardNote } = {}): CardData {
  const lang = getRequestLang();
  const sw = lang === "sw";
  const preview = displayImages(product)[0];
  const deal = activeCampaign(product, now);
  const avail = availability(product, lang);
  const stock = avail.collectToday
    ? { text: sw ? "Ipo" : "In stock", tone: "success" }
    : avail.orderable
      ? { text: avail.short, tone: avail.tone }
      : avail.askForPrice
        ? { text: avail.short, tone: "muted" }
        : { text: sw ? "Imeisha" : "Sold out", tone: "muted" };
  const several = product.unitsOfModel && product.unitsOfModel > 1 ? product.unitsOfModel : 0;
  const units = several
    ? product.configsOfModel
      ? sw
        ? `Chaguo ${product.configsOfModel} · vifaa ${several}`
        : `${product.configsOfModel} configurations · ${several} units`
      : sw
        ? `Vifaa ${several} vilivyopimwa vya kuchagua`
        : `${several} tested units to choose from`
    : "";
  const noPhoto = preview ? null : iconOf(noPhotoIcon(product));
  const alt = preview?.alt && preview.alt !== product.name ? preview.alt : undefined;
  // A renewed unit's battery is on its condition line, so it isn't repeated in the specs.
  const specs = cardSpecs(product).slice(0, product.departmentSlug === "laptops" ? 3 : 2).join(" · ");
  const c: CardData = {
    id: product.id,
    href: productHref(product),
    full: product.name,
    name: product.choices?.name ?? cardName(product.name),
    brand: hasBrand(product) ? product.brand : undefined,
    img: preview ? { url: preview.url, alt, w: preview.width, h: preview.height } : undefined,
    ph: noPhoto ? { icon: noPhoto.icon, w: noPhoto.w } : undefined,
    eager: priority || undefined,
    drawing: (preview && isStandin(preview)) || undefined,
    deal: deal ? discountPct(deal) : undefined,
    // Condition tag: "Renewed" (Deed-tested), "Vendor-refurbished" or "New", with its icon, in the
    // same words as the product page, the filters and the grade guide.
    tag: conditionLabel(product, lang),
    refurb: product.mode === "deed_renewed" || product.mode === "vendor_refurbished" || undefined,
    vendorRefurb: product.mode === "vendor_refurbished" || undefined,
    rating: product.rating ? { avg: product.rating.average.toFixed(1), count: product.rating.count } : undefined,
    noKeyboard: missingKeyboard(product.name) ? (sw ? "Haina kibodi" : "Keyboard not included") : undefined,
    specs: specs || undefined,
    unit: product.unit ? `${sw ? "Daraja" : "Grade"} ${product.unit.passport.grade} · ${sw ? "Betri" : "Battery"} ${product.unit.passport.batteryHealthPct}%` : undefined,
    note: note ?? (units ? { text: units, tone: "info" } : undefined),
    choices: product.choices
      ? {
          name: product.choices.name,
          text: choiceCount(product.choices, lang),
          ...(product.choices.colours.length > 1 ? { swatches: product.choices.colours.slice(0, 5).map((x) => swatch(x) ?? "var(--line)") } : {}),
        }
      : undefined,
    price: avail.askForPrice ? null : formatKes(deal?.dealPrice ?? product.price),
    was: deal && !avail.askForPrice ? formatKes(deal.referencePrice) : undefined,
    from: several || product.choices?.from ? true : undefined,
    action: CURRENT_PHASE < 2 ? undefined : avail.orderable ? (product.choices ? "choose" : "add") : avail.askForPrice ? undefined : "notify",
    save: CURRENT_PHASE >= 2 || undefined,
    stock,
    off: avail.orderable ? undefined : true,
  };
  // What a card doesn't have isn't sent at all.
  return Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined)) as unknown as CardData;
}

/** Kept for callers: the short name lists use (lib/catalog.ts modelName). */
export const cardName = modelName;

export function ProductGrid({ products, now }: { products: Product[]; now?: number }) {
  return (
    <div className="product-grid">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < 4} now={now} />
      ))}
    </div>
  );
}

function cardSpecs(product: Product): string[] {
  return product.unit ? product.keySpecs.filter((s) => !/^(battery|betri)\b/i.test(s.trim())) : product.keySpecs;
}
