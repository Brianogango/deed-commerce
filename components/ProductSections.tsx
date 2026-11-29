import Link from "next/link";

import { availability, currentPrice, productHref } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";

import { Icon } from "./Icon";
import { ProductImage } from "./ProductImage";

export function Gallery({ product, badge, caption }: { product: Product; badge?: React.ReactNode; caption?: string }) {
  const thumbs = product.images.slice(1, 5);
  return (
    <div className="gallery">
      <div className="gallery-main">
        <ProductImage product={product} sizes="(max-width: 900px) 100vw, 560px" priority />
        {badge ? <div className="gallery-badge">{badge}</div> : null}
      </div>
      {thumbs.length ? (
        <ul className="gallery-thumbs">
          {thumbs.map((img, i) => (
            <li key={img.url}>
              <ProductImage product={product} index={i + 1} sizes="120px" />
            </li>
          ))}
        </ul>
      ) : null}
      {caption && product.images.length ? <p className="t-small t-muted">{caption}</p> : null}
    </div>
  );
}

export function SummaryTiles({ tiles }: { tiles: { label: string; value: string }[] }) {
  return (
    <dl className="summary-tiles">
      {tiles.map((t) => (
        <div key={t.label}>
          <dt>{t.label}</dt>
          <dd>{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function InTheBox({ product }: { product: Product }) {
  if (!product.inTheBox.length) return null;
  return (
    <section className="section" aria-labelledby="in-the-box">
      <p className="eyebrow">In the box</p>
      <h2 className="t-h2" id="in-the-box" style={{ margin: "8px 0 20px" }}>
        What you get.
      </h2>
      <ul className="box-grid">
        {product.inTheBox.map((b) => (
          <li key={b.title} className="card">
            <strong>{b.title}</strong>
            <span className="t-small t-body2">{b.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SpecsTable({ product }: { product: Product }) {
  if (!product.specs.length) return null;
  return (
    <section className="section" aria-labelledby="specs">
      <p className="eyebrow">Specifications</p>
      <h2 className="t-h2" id="specs" style={{ margin: "8px 0 20px" }}>
        The details.
      </h2>
      <dl className="specs-table">
        {product.specs.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
        <div>
          <dt>Brand</dt>
          <dd>
            <Link href={`/brands/${product.brandSlug}`}>{product.brand}</Link>
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** "Works with" comes from the ERP's compatibility rules (A1.8). */
export function WorksWith({ items, now }: { items: Product[]; now: number }) {
  if (!items.length) return null;
  return (
    <section className="section" aria-labelledby="works-with">
      <h2 className="t-h3" id="works-with" style={{ marginBottom: 14 }}>
        Works with
      </h2>
      <ul className="works-with">
        {items.map((p) => {
          const a = availability(p);
          return (
            <li key={p.id} className="card">
              <span className="works-thumb">
                <ProductImage product={p} sizes="48px" />
              </span>
              <span className="works-text">
                <Link href={productHref(p)}>{p.name}</Link>
                <span className={`stock stock-${a.tone}`}>{a.short}</span>
              </span>
              <span className="price">{formatKes(currentPrice(p, now))}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Promises({ items }: { items: { icon: string; title: string; text: string }[] }) {
  return (
    <ul className="promises">
      {items.map((i) => (
        <li key={i.title}>
          <Icon name={i.icon} />
          <span>
            <strong>{i.title}</strong> {i.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
