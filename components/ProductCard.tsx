import Link from "next/link";
import { lipaExample } from "@/lib/lipa-example";
import { formatKes } from "@/lib/format";
import { CollectWhen } from "@/components/CollectWhen";
import { heldAt } from "@/lib/collection";
import { hasBrand } from "@/lib/erp/from-erp";

import { activeCampaign, availability, conditionLabel, discountPct, modelName, productHref } from "@/lib/catalog";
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
  const lang = getRequestLang();
  const sw = lang === "sw";
  const deal = activeCampaign(product, now);
  const avail = availability(product, lang);

  // Condition tag: "Renewed" (Deed-tested), "Vendor-refurbished" or "New", with its icon, in the
  // same words as the product page, the filters and the grade guide.
  const refurb = product.mode === "deed_renewed" || product.mode === "vendor_refurbished";
  const carePlans = (product.unit?.upgrades ?? []).find((g) => g.kind === "care")?.options.filter((o) => !o.included) ?? [];
  const careFrom = carePlans.length ? { price: Math.min(...carePlans.map((o) => o.priceDelta)), months: Math.max(...carePlans.map((o) => o.months ?? 0)) } : null;
  const lipa = CURRENT_PHASE >= 3 ? lipaExample(product.price) : null;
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
          ) : CURRENT_PHASE >= 2 && !avail.askForPrice ? (
            // Sold out: Notify me lives on the product page (one SMS when it's back); the card leads there.
            <Link href={`${productHref(product)}#notify`} className="card-notify" prefetch={false} aria-label={sw ? "Nijulishe ikirudi" : "Notify me when it's back"} title={sw ? "Nijulishe ikirudi" : "Notify me when it's back"}>
              <Icon name="bell" />
              <span className="card-notify-text">{sw ? "Nijulishe" : "Notify me"}</span>
            </Link>
          ) : null}
        </div>
        <div className="card-meta">
          <span>{sw ? "Bila VAT" : "excl. VAT"}</span>
          <span className={`stock stock-${avail.collectToday ? "success" : avail.tone}`}>
            {avail.collectToday ? <CollectWhen stock={heldAt(product)} short fallback={avail.short} template={`{when}${avail.short.includes(" · ") ? ` · ${avail.short.split(" · ")[1]}` : ""}`} /> : avail.short}
          </span>
        </div>
        {/* Renewed laptops: what cover and paying bit by bit would cost, before opening the page. */}
        {refurb && avail.orderable && (careFrom || lipa) ? (
          <div className="card-plans">
            {careFrom ? (
              <span>
                <Icon name="shield-halved" />
                <span>
                  <b>Deed Care+</b> {sw ? "kuanzia" : "from"} {formatKes(careFrom.price)} · {sw ? `hadi miezi ${careFrom.months}` : `up to ${careFrom.months} months`}
                </span>
              </span>
            ) : null}
            {lipa ? (
              <span>
                <Icon name="credit-card" />
                <span>
                  <b>Lipa Pole Pole</b> {sw ? "kuanzia" : "from"} {formatKes(lipa.amount)} × {lipa.parts}
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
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
