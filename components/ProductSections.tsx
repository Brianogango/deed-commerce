import Link from "next/link";

import { availability, currentPrice, productHref } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { type KeySpecKind, specSheet } from "@/lib/spec-sheet";
import { displayImages, isStandin } from "@/lib/standin";
import { dict } from "@/lib/i18n";
import { absoluteUrl, whatsappLink } from "@/lib/site";
import { getRequestLang } from "@/lib/i18n/request";

import { GalleryViewer } from "./GalleryViewer";
import { Icon } from "./Icon";
import { ProductCard } from "./ProductCard";
import { ProductImage } from "./ProductImage";
import { SetupBundle } from "./SetupBundle";
import { ShelfArrows } from "./ShelfArrows";
import { relatedTo, setupFor } from "@/lib/recommend";

export function Gallery({ product, badge, caption }: { product: Product; badge?: React.ReactNode; caption?: string }) {
  const images = displayImages(product);
  const indexes = images.map((_, i) => i);
  return (
    <div className="gallery">
      <GalleryViewer
        slides={indexes.map((i) => (
          <ProductImage key={i} product={product} index={i} sizes="(max-width: 900px) 100vw, 560px" priority={i === 0} />
        ))}
        thumbs={indexes.map((i) => (
          <ProductImage key={i} product={product} index={i} sizes="120px" />
        ))}
        labels={indexes.map((i) => images[i]?.alt || dict(getRequestLang()).product.photo.replace("{n}", String(i + 1)))}
        badge={badge}
        prevIcon={<Icon name="chevron-left" />}
        nextIcon={<Icon name="chevron-right" />}
      />
      {/* The "photos of this exact laptop" caption only applies to real photos, not the sample illustrations. */}
      {caption && product.images.some((i) => !i.url.startsWith("/sample/")) ? <p className="t-small t-muted">{caption}</p> : null}
      {/* Said once, under the gallery, rather than printed on each image where it would collide with badges. */}
      {images.some(isStandin) ? <p className="t-small t-muted">{dict(getRequestLang()).product.illustrations}</p> : null}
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

const KEY_ICON: Record<KeySpecKind, string> = {
  processor: "microchip",
  memory: "memory",
  storage: "hard-drive",
  display: "desktop",
  graphics: "sliders",
  os: "compact-disc",
};

/** Key specs at the top of the product page: what a buyer compares first, as a short icon list, then a link to the rest. */
export function KeySpecs({ product }: { product: Product }) {
  const sheet = specSheet(product);
  if (!sheet.key.length) return null;
  const t = dict(getRequestLang()).product;
  const extra = sheet.more.length + sheet.features.length;
  return (
    <div className="key-specs">
      <h2 className="key-specs-title">{t.keyFeatures}</h2>
      <dl>
        {sheet.key.map((k) => (
          <div key={k.kind}>
            {/* The value says what it is ("8 GB DDR4", "15.6\" Full HD"); the label is for screen readers. */}
            <dt className="visually-hidden">{k.label}</dt>
            <dd title={k.label}>{k.value}</dd>
          </div>
        ))}
      </dl>
      {extra || sheet.about || product.inTheBox.length ? (
        <a href="#specs" className="text-link key-specs-all">
          {t.allSpecs} <Icon name="chevron-down" />
        </a>
      ) : null}
    </div>
  );
}

/**
 * Below the fold: the details a buyer checks before deciding (A1.8). On the left, what it is, what's in
 * the box and a person to ask; on the right, each key spec with what it means in plain words, then the
 * rest of the sheet. "About this product" shows only when the description says more than the rows do.
 */
export function ProductDetails({ product, showBox = true }: { product: Product; showBox?: boolean }) {
  const sheet = specSheet(product);
  const box = showBox ? product.inTheBox : [];
  if (!sheet.key.length && !sheet.more.length && !sheet.features.length && !sheet.about && !box.length) return null;
  const t = dict(getRequestLang()).product;
  const model = product.name.split(" — ")[0]!;
  const ask = whatsappLink(t.askMessage(model, absoluteUrl(productHref(product))));
  return (
    <section className="section details" aria-labelledby="specs-title" id="specs">
      <div className="details-side">
        <p className="eyebrow">{t.specs}</p>
        <h2 className="t-h2" id="specs-title">
          {t.details}
        </h2>
        <p className="t-body2 t-muted details-intro">{t.specsIntro(model)}</p>
        <Link href={`/brands/${product.brandSlug}`} className="text-link">
          {t.moreFrom(product.brand)} <Icon name="chevron-right" />
        </Link>

        {box.length ? (
          <div className="details-box">
            <h3 className="details-label">
              <Icon name="box-open" /> {t.inTheBox}
            </h3>
            <ul>
              {box.map((b) => (
                <li key={b.title}>
                  <strong>{b.title}</strong>
                  {b.detail ? <span className="t-muted"> · {b.detail}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="details-ask">
          <span className="details-ask-icon" aria-hidden="true">
            <Icon name="headset" />
          </span>
          <div>
            <strong>{t.askTitle}</strong>
            <p className="t-small t-body2">{t.askText}</p>
            <a href={ask} className="text-link" target="_blank" rel="noopener">
              <Icon name="whatsapp" /> {t.askCta}
            </a>
          </div>
        </div>
      </div>

      <div className="details-main">
        {sheet.key.length ? (
          <dl className="details-key">
            {sheet.key.map((k) => (
              <div key={k.kind}>
                <span className="key-specs-icon" aria-hidden="true">
                  <Icon name={KEY_ICON[k.kind]} />
                </span>
                <dt>{k.label}</dt>
                <dd>
                  <strong>{k.value}</strong>
                  <span>{t.specHelp[k.kind]}</span>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {sheet.more.length ? (
          <>
            <h3 className="details-label">{t.moreSpecs}</h3>
            <dl className="details-rows">
              {sheet.more.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : null}

        {sheet.features.length ? (
          <>
            <h3 className="details-label">{t.moreFeatures}</h3>
            <ul className="specs-features">
              {sheet.features.map((f) => (
                <li key={f}>
                  <Icon name="check" />
                  {f}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {sheet.about ? (
          <>
            <h3 className="details-label">{t.aboutProduct}</h3>
            <p className="t-body2 specs-about">{sheet.about}</p>
          </>
        ) : null}
      </div>
    </section>
  );
}

/**
 * On a phone the details and the reviews share one place, as two tabs, so the page doesn't run on;
 * on wider screens both show, one after the other. Plain radio buttons and CSS: no client code.
 */
export function DetailTabs({ details, reviews }: { details: React.ReactNode; reviews: React.ReactNode }) {
  const t = dict(getRequestLang()).product;
  return (
    <div className="pdp-tabs">
      <input type="radio" name="pdp-tab" id="pdp-tab-specs" className="pdp-tab-input" defaultChecked />
      <input type="radio" name="pdp-tab" id="pdp-tab-reviews" className="pdp-tab-input" />
      <div className="pdp-tab-bar">
        <label htmlFor="pdp-tab-specs">{t.specs}</label>
        <label htmlFor="pdp-tab-reviews">{t.reviewsTab}</label>
      </div>
      <div className="pdp-panel pdp-panel-specs">{details}</div>
      <div className="pdp-panel pdp-panel-reviews">{reviews}</div>
    </div>
  );
}

/** "Works with" comes from the ERP's compatibility rules (A1.8). */
const SLOT_ICONS: Record<string, string> = {
  bag: "briefcase",
  mouse: "computer-mouse",
  keyboard: "keyboard",
  audio: "headphones",
  office: "file-word",
  security: "shield-halved",
  power: "bolt",
  monitor: "desktop",
  storage: "hard-drive",
  cable: "plug",
  ink: "droplet",
  linked: "box-open",
};

/** "Complete your setup" (lib/recommend.ts): things that go with this product, added in one tap. */
export function CompleteSetup({ product, all, now, exclude = [] }: { product: Product; all: Product[]; now: number; exclude?: string[] }) {
  const items = setupFor(product, all, now).filter((i) => !exclude.includes(i.product.id));
  if (!items.length || !availability(product).orderable) return null;
  const t = dict(getRequestLang()).product;
  return (
    <section className="section setup-section" aria-labelledby="setup">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t.setupEyebrow}</p>
          <h2 className="t-h2" id="setup">
            {t.setupTitle}
          </h2>
          <p className="t-body2 t-muted">{t.setupSub}</p>
        </div>
      </div>
      <SetupBundle
        productId={product.id}
        mainPrice={currentPrice(product, now)}
        tiles={items.map(({ product: p, slot }) => ({
          id: p.id,
          name: p.name,
          href: productHref(p),
          price: currentPrice(p, now),
          why: t.setupWhy[slot] ?? "",
          // No photo yet: the slot's icon says more than a stand-in drawing of another part.
          image: p.images.some((i) => !isStandin(i)) ? <ProductImage product={p} sizes="160px" /> : <Icon name={SLOT_ICONS[slot] ?? "box-open"} />,
        }))}
        icons={{ cart: <Icon name="cart-shopping" />, check: <Icon name="check" /> }}
        t={{ add: [t.setupAdd(1), t.setupAdd(2).replace("2", "{n}")], added: t.setupAdded, total: [t.setupTotal(1), t.setupTotal(2).replace("2", "{n}")], none: t.setupNone, pick: t.setupPick }}
      />
    </section>
  );
}

/** "Other options like this": other builds of the model, then near it in price. */
export function RelatedOptions({ product, all, now, exclude = [] }: { product: Product; all: Product[]; now: number; exclude?: string[] }) {
  const items = relatedTo(product, all, now).filter((p) => !exclude.includes(p.id));
  if (!items.length) return null;
  const t = dict(getRequestLang()).product;
  return (
    <section className="section" aria-labelledby="related">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t.relatedEyebrow}</p>
          <h2 className="t-h2" id="related">
            {t.relatedTitle}
          </h2>
        </div>
        {items.length > 4 ? (
          <span className="section-actions">
            <ShelfArrows target="related-shelf" prevIcon={<Icon name="chevron-left" />} nextIcon={<Icon name="chevron-right" />} />
          </span>
        ) : null}
      </div>
      <div className="shelf" id="related-shelf">
        {items.map((p) => (
          <ProductCard key={p.id} product={p} now={now} />
        ))}
      </div>
    </section>
  );
}

export function WorksWith({ items, now }: { items: Product[]; now: number }) {
  if (!items.length) return null;
  const lang = getRequestLang();
  return (
    <section className="section" aria-labelledby="works-with">
      <h2 className="t-h3" id="works-with" style={{ marginBottom: 14 }}>
        {dict(lang).product.worksWith}
      </h2>
      <ul className="works-with">
        {items.map((p) => {
          const a = availability(p, lang);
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
