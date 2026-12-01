import Link from "next/link";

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
 * Product card (§14.4): photo well (deal badge or "New · sealed" top-left,
 * grade bottom-left) · brand and condition · name · key specs · rating ·
 * price (struck price on a deal) · stock line. No monthly prices.
 *
 * Quick add (Phase 2) puts the item in the cart with its standard build;
 * upgrades are chosen on the product page.
 */
export function ProductCard({ product, priority, now }: { product: Product; priority?: boolean; now?: number }) {
  const lang = getRequestLang();
  const sw = lang === "sw";
  const deal = activeCampaign(product, now);
  const avail = availability(product, lang);
  const grade = product.unit?.passport.grade;

  return (
    <article className={`product-card${avail.orderable ? "" : " is-unavailable"}`}>
      <div className="well">
        <ProductImage product={product} sizes="(max-width: 900px) 50vw, 300px" priority={priority} />
        {deal ? <span className="badge badge-deal badge-top">−{discountPct(deal)}%</span> : null}
        {/* Condition mark (top right): refurbished or new, at a glance. */}
        {(() => {
          const refurb = product.mode === "deed_renewed" || product.mode === "vendor_refurbished";
          const label = product.mode === "vendor_refurbished" ? (sw ? "Imerekebishwa na muuzaji" : "Vendor-refurbished") : refurb ? (sw ? "Imerekebishwa" : "Refurbished") : sw ? "Mpya" : "New";
          return (
            <span className="cond-mark" title={label}>
              <Icon name={refurb ? "recycle" : "box-open"} />
              <span className="cond-text">{label}</span>
            </span>
          );
        })()}
        {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
        {grade ? <span className={`badge badge-grade badge-bottom${grade === "A" ? " badge-grade-a" : ""}`}>{sw ? "Daraja" : "Grade"} {grade}</span> : null}
      </div>
      <div className="body">
        <span className="brand">
          {product.brand} · {conditionLabel(product, lang)}
        </span>
        <h3 className="name">
          <Link href={productHref(product)}>{product.name}</Link>
        </h3>
        {product.keySpecs.length ? (
          <div className="specs">
            {product.keySpecs.slice(0, 2).map((s) => (
              <span key={s} className="badge badge-soft">
                {s}
              </span>
            ))}
          </div>
        ) : null}
        {product.rating ? (
          <span className="rating">
            <Icon name="star" />
            <strong>{product.rating.average.toFixed(1)}</strong>
            <span className="t-muted">({product.rating.count})</span>
            <span className="visually-hidden">{sw ? " maoni ya wanunuzi waliothibitishwa" : " verified reviews"}</span>
          </span>
        ) : null}
        <span className={`stock stock-${avail.tone}`}>{avail.short}</span>
        <div className="foot">
          <Price product={product} now={now} />
          {CURRENT_PHASE >= 2 && avail.orderable && (product.mode === "deed_renewed" || product.mode === "new_stocked") ? (
            <QuickAdd productId={product.id} name={product.name} cartIcon={<Icon name="cart-shopping" />} doneIcon={<Icon name="check" />} />
          ) : null}
        </div>
      </div>
    </article>
  );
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
