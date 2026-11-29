import Link from "next/link";

import { activeCampaign, availability, conditionLabel, discountPct, productHref } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";

import { Icon } from "./Icon";
import { Price } from "./Price";
import { ProductImage } from "./ProductImage";

/**
 * Product card (§14.4): photo well (deal badge or "New · sealed" top-left,
 * grade bottom-left) · brand and condition · name · key specs · rating ·
 * price (struck price on a deal) · stock line. No monthly prices.
 *
 * Quick add arrives with the cart in Phase 2; in Phase 1 the card opens the
 * product page, where the customer can order on WhatsApp.
 */
export function ProductCard({ product, priority, now }: { product: Product; priority?: boolean; now?: number }) {
  const deal = activeCampaign(product, now);
  const avail = availability(product);
  const grade = product.unit?.passport.grade;

  return (
    <article className={`product-card${avail.orderable ? "" : " is-unavailable"}`}>
      <div className="well">
        <ProductImage product={product} sizes="(max-width: 900px) 50vw, 300px" priority={priority} />
        {deal ? (
          <span className="badge badge-deal badge-top">−{discountPct(deal)}%</span>
        ) : product.mode === "new_stocked" ? (
          <span className="badge badge-new badge-top">New · sealed</span>
        ) : product.mode === "vendor_refurbished" ? (
          <span className="badge badge-outline badge-top">Vendor-refurbished</span>
        ) : null}
        {grade ? <span className={`badge badge-grade badge-bottom${grade === "A" ? " badge-grade-a" : ""}`}>Grade {grade}</span> : null}
      </div>
      <div className="body">
        <span className="brand">
          {product.brand} · {conditionLabel(product)}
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
            <span className="visually-hidden"> verified reviews</span>
          </span>
        ) : null}
        <span className={`stock stock-${avail.tone}`}>{avail.short}</span>
        <div className="foot">
          <Price product={product} now={now} />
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
