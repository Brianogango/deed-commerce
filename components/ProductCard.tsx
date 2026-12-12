import Link from "next/link";
import { hasBrand } from "@/lib/erp/from-erp";

import { activeCampaign, availability, conditionLabel, discountPct, productHref } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";
import { getRequestLang } from "@/lib/i18n/request";

import { CURRENT_PHASE } from "@/lib/site";

import { Icon } from "./Icon";
import { Price } from "./Price";
import { ProductImage } from "./ProductImage";
import { QuickAdd } from "./QuickAdd";
import { SaveButton } from "./SaveButton";

/**
 * Product card (§14.4): white photo well (deal % top-left, condition top-right,
 * save heart) · brand and rating · name (two lines) · key specs · price with the
 * struck price on a deal · quick add · "VAT included" and the stock line.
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
  const lang = getRequestLang();
  const sw = lang === "sw";
  const deal = activeCampaign(product, now);
  const avail = availability(product, lang);

  // Condition tag: "Renewed" (Deed-tested), "Vendor-refurbished" or "New", with its icon, in the
  // same words as the product page, the filters and the grade guide.
  const refurb = product.mode === "deed_renewed" || product.mode === "vendor_refurbished";
  const tagIcon = refurb ? "recycle" : "box-open";
  const tagLabel = conditionLabel(product, lang);

  return (
    <article className={`product-card${avail.orderable ? "" : " is-unavailable"}`}>
      <div className="well">
        <ProductImage product={product} sizes="(max-width: 900px) 50vw, 300px" priority={priority ? "eager" : undefined} />
        {deal ? <span className="deal-pill card-deal">−{discountPct(deal)}%</span> : null}
        <span className={`card-tag${product.mode === "vendor_refurbished" ? " is-outline" : ""}`} title={tagLabel}>
          <Icon name={tagIcon} />
          <span className="card-tag-text">{tagLabel}</span>
        </span>
        {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
      </div>
      <div className="body">
        <div className="card-top">
          {hasBrand(product) ? <span className="brand">{product.brand}</span> : <span />}
          {product.rating ? (
            <span className="rating">
              <Icon name="star" />
              {product.rating.average.toFixed(1)}
              <span className="visually-hidden">
                {sw ? ` kutoka maoni ${product.rating.count} ya wanunuzi waliothibitishwa` : ` from ${product.rating.count} verified reviews`}
              </span>
            </span>
          ) : null}
        </div>
        <h3 className="name">
          <Link href={productHref(product)} prefetch={prefetch} title={product.name}>
            {cardName(product.name)}
          </Link>
        </h3>
        {product.keySpecs.length ? <span className="card-specs">{product.keySpecs.slice(0, 2).join(" · ")}</span> : null}
        {note ? <span className={`card-note is-${note.tone}`}>{note.text}</span> : null}
        {!note && product.unitsOfModel && product.unitsOfModel > 1 ? (
          <span className="card-note is-info">
            {product.configsOfModel
              ? sw
                ? `Chaguo ${product.configsOfModel} · RAM, hifadhi na daraja · kuanzia bei hii`
                : `${product.configsOfModel} options · memory, storage, grade · from this price`
              : sw
                ? `Vifaa ${product.unitsOfModel} vilivyopimwa · bei kuanzia hii`
                : `${product.unitsOfModel} tested units · from this price`}
          </span>
        ) : null}
        <div className="foot">
          <Price product={product} now={now} />
          {CURRENT_PHASE >= 2 && avail.orderable ? (
            <QuickAdd productId={product.id} name={product.name} cartIcon={<Icon name="cart-shopping" />} doneIcon={<Icon name="check" />} />
          ) : null}
        </div>
        <div className="card-meta">
          <span>{sw ? "Pamoja na VAT" : "VAT included"}</span>
          <span className={`stock stock-${avail.collectToday ? "success" : avail.tone}`}>{avail.short}</span>
        </div>
      </div>
    </article>
  );
}

/**
 * ERP names run on with specs after a dash ("HP Omen 16 - Gaming Laptop 16 - am0073dx - ...").
 * The card shows the model, the part before the first dash, when that reads as a name (two words or more); the specs line
 * and the product page carry the rest.
 */
export function cardName(name: string): string {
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

export function ProductGrid({ products, now }: { products: Product[]; now?: number }) {
  return (
    <div className="product-grid">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < 4} now={now} />
      ))}
    </div>
  );
}
