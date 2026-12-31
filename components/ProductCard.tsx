import Link from "next/link";
import { displayImages, isStandin } from "@/lib/standin";
import { hasBrand } from "@/lib/erp/from-erp";

import { activeCampaign, availability, conditionLabel, discountPct, modelName, productHref } from "@/lib/catalog";
import { choiceCount, swatch } from "@/lib/choices";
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
 * save heart) · category · brand and rating · name (two lines) · key specs · price with the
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
  const preview = displayImages(product)[0];
  const deal = activeCampaign(product, now);
  const avail = availability(product, lang);
  const cardStock = avail.collectToday
    ? { text: sw ? "Ipo" : "In stock", tone: "success" }
    : avail.orderable
      ? { text: sw ? "Inapatikana" : "Available", tone: "success" }
      : avail.askForPrice
        ? { text: avail.short, tone: "muted" }
        : { text: sw ? "Imeisha" : "Sold out", tone: "muted" };

  // Condition tag: "Renewed" (Deed-tested), "Vendor-refurbished" or "New", with its icon, in the
  // same words as the product page, the filters and the grade guide.
  const refurb = product.mode === "deed_renewed" || product.mode === "vendor_refurbished";
  const tagIcon = refurb ? "recycle" : "box-open";
  const tagLabel = conditionLabel(product, lang);

  return (
    <article className={`product-card${avail.orderable ? "" : " is-unavailable"}`}>
      <div className="well">
        <ProductImage product={product} sizes="(max-width: 900px) 50vw, 300px" priority={priority ? "eager" : undefined} />
        {preview && isStandin(preview) ? (
          <span className="illustration-label">{sw ? "Mchoro" : "Illustration"}</span>
        ) : null}
        {deal ? <span className="deal-pill card-deal">−{discountPct(deal)}%</span> : null}
        <span className={`card-tag${product.mode === "vendor_refurbished" ? " is-outline" : ""}`} title={tagLabel}>
          <Icon name={tagIcon} />
          <span className="card-tag-text">{tagLabel}</span>
        </span>
        {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
      </div>
      <div className="body">
        {product.categoryName ? <span className="card-cat">{product.categoryName}</span> : null}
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
            {product.choices?.name ?? cardName(product.name)}
          </Link>
        </h3>
        {/* A renewed unit's battery is on its condition line below, so it isn't repeated here. */}
        {cardSpecs(product).length ? <span className="card-specs">{cardSpecs(product).slice(0, product.departmentSlug === "laptops" ? 3 : 2).join(" · ")}</span> : null}
        {product.unit ? (
          <span className="unit-condition">
            {sw ? "Daraja" : "Grade"} {product.unit.passport.grade} · {sw ? "Betri" : "Battery"} {product.unit.passport.batteryHealthPct}%
          </span>
        ) : null}
        {note ? <span className={`card-note is-${note.tone}`}>{note.text}</span> : null}
        {!note && product.unitsOfModel && product.unitsOfModel > 1 ? (
          <span className="card-note is-info">
            {product.configsOfModel
              ? sw
                ? `Chaguo ${product.configsOfModel} · RAM, hifadhi na daraja`
                : `${product.configsOfModel} options · memory, storage, grade`
              : sw
                ? `Vifaa ${product.unitsOfModel} vilivyopimwa vya kuchagua`
                : `${product.unitsOfModel} tested units to choose from`}
          </span>
        ) : null}
        {product.choices ? (
          <span className="card-choices">
            {product.choices.colours.length > 1 ? (
              <span className="card-swatches" aria-hidden="true">
                {product.choices.colours.slice(0, 5).map((c) => (
                  <i key={c} style={{ background: swatch(c) ?? "var(--line)" }} />
                ))}
              </span>
            ) : null}
            {choiceCount(product.choices, lang)}
          </span>
        ) : null}
        <div className="foot">
          <Price product={product} now={now} from={Boolean((product.unitsOfModel && product.unitsOfModel > 1) || product.choices?.from)} />
          {CURRENT_PHASE >= 2 && avail.orderable && product.choices ? (
            // Several colours or lengths: the customer picks one first, so nothing is added for them.
            <Link href={productHref(product)} className="card-notify" prefetch={false} aria-label={sw ? `Chagua ${product.choices.name}` : `Choose ${product.choices.name}`}>
              <Icon name="list" />
              <span className="card-notify-text">{sw ? "Chagua" : "Choose"}</span>
            </Link>
          ) : CURRENT_PHASE >= 2 && avail.orderable ? (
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
          {/* A card only says whether it can be bought: in stock, available to order, or sold out. When and
              where to collect, and how long an order-in takes, are on the product page. */}
          <span className={`stock stock-${cardStock.tone}`}>{cardStock.text}</span>
        </div>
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

function cardSpecs(product: Product): string[] {
  return product.unit ? product.keySpecs.filter((s) => !/^(battery|betri)\b/i.test(s.trim())) : product.keySpecs;
}
