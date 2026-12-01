import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { Configurator } from "@/components/Configurator";
import { Icon } from "@/components/Icon";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { RecordView } from "@/components/compare/RecentlyViewed";
import { SaveButton } from "@/components/SaveButton";
import { JsonLd } from "@/components/JsonLd";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { ProductCard } from "@/components/ProductCard";
import { Gallery, SpecsTable, WorksWith } from "@/components/ProductSections";
import { ProductImage } from "@/components/ProductImage";
import { UnitPassport } from "@/components/UnitPassport";
import { activeCampaign, availability, currentPrice, discountPct, productHref } from "@/lib/catalog";
import { getProductBySlug, getProducts } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { absoluteUrl, CURRENT_PHASE, site, whatsappLink } from "@/lib/site";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { productLd } from "@/lib/structured-data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getProducts()).filter((p) => p.mode === "deed_renewed").map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/renewed/[slug]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  const product = await getProductBySlug((await params).slug);
  if (!product?.unit) return {};
  const pp = product.unit.passport;
  return {
    title: (lang === "en" && product.seoTitle) || t.renewed.metaTitle(product.name, pp.grade),
    description:
      (lang === "en" && product.seoDescription) ||
      t.renewed.metaDescription(product.name, pp.grade, pp.batteryHealthPct, pp.storageHealthPct, pp.checks.filter((c) => c.passed).length, pp.checks.length, formatKes(product.price)),
    ...pageMeta(lang, productHref(product)),
  };
}

/**
 * Deed-tested renewed product page (A1.9): evidence first, then the build,
 * then one clear way to pay. It sells one exact unit (§3: unit listing).
 */
export default async function RenewedPage({ params }: PageProps<"/[lang]/renewed/[slug]">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.renewed;
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  if (product.mode !== "deed_renewed" || !product.unit) permanentRedirect(productHref(product));

  const now = Date.now();
  const unit = product.unit;
  const pp = unit.passport;
  const campaign = activeCampaign(product, now);
  const avail = availability(product, lang);
  const all = await getProducts();
  const similar = all
    .filter((p) => p.id !== product.id && p.mode === "deed_renewed" && p.unit?.available)
    .sort((a, b) => Number(b.unit?.passport.grade === pp.grade) - Number(a.unit?.passport.grade === pp.grade) || Math.abs(a.price - product.price) - Math.abs(b.price - product.price))
    .slice(0, 4);
  const worksWith = product.worksWith.map((id) => all.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const ADD_ON_ICONS: Record<string, string> = { Earbuds: "headphones", Headphones: "headphones" };
  const addOns = product.addOnIds
    .map((id) => all.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && availability(p!).orderable)
    .slice(0, 3)
    .map((p) => ({ id: p.id, name: p.name, price: currentPrice(p, now), icon: <Icon name={ADD_ON_ICONS[p.attributes.type ?? ""] ?? "box-open"} /> }));

  return (
    <div className="container">
      <Link href="/c/laptops?category=renewed-laptops" className="back-link">
        <Icon name="arrow-left" /> Back to renewed laptops
      </Link>

      <div className="pdp">
        <div className="gallery-wrap">
          <Gallery product={product} badge={campaign ? <span className="deal-pill">−{discountPct(campaign)}%</span> : undefined} caption={t.caption(pp.serialMasked)} />
          <span className="pdp-tag">
            <Icon name="rotate-left" /> {t.renewed}
          </span>
        </div>

        <div className="pdp-info">
          <h1 className="t-h1 pdp-title">{product.name}</h1>
          <div className="pdp-tags">
            <span className="pdp-tag-inline">
              <Icon name="rotate-left" /> {t.renewed}
            </span>
            <span className={`pdp-tag-inline grade-${pp.grade.toLowerCase()}`}>
              {t.grade} {pp.grade}
            </span>
          </div>

          <div className="pdp-features">
            <h2>{t.keyFeatures}</h2>
            <ul>
              <li>{t.featGrade(pp.grade, t.gradeWords[pp.grade] ?? "", pp.checks.filter((c) => c.passed).length, pp.checks.length, pp.batteryHealthPct)}</li>
              <li>{product.specs.filter((sp) => ["Memory", "Storage", "Screen"].includes(sp.label)).map((sp) => (sp.label === "Memory" ? `${sp.value} memory` : sp.value)).join(" · ")}</li>
              <li>{t.featWarranty(product.warranty.months)}</li>
            </ul>
          </div>

          {avail.orderable ? (
            <Configurator
              basePrice={campaign?.dealPrice ?? product.price}
              referencePrice={campaign?.referencePrice}
              discountPct={campaign ? discountPct(campaign) : undefined}
              groups={unit.upgrades}
              addOns={addOns}
              available={unit.available}
              readyDays={unit.upgradeReadyDays}
              locationName={unit.locationName}
              productName={product.name}
              serialMasked={pp.serialMasked}
              pageUrl={absoluteUrl(productHref(product))}
              whatsappNumber={site.whatsapp}
              t={d.config}
              commerce={CURRENT_PHASE >= 2}
              productId={product.id}
              saveForIt={
                CURRENT_PHASE >= 3 ? (
                  <>
                    {t.orSave} <Link href={`/lipa-pole-pole?product=${product.id}`}>Lipa Pole Pole</Link> {t.andCollect}
                  </>
                ) : undefined
              }
              saveButton={CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : undefined}
              icons={{
                cart: <Icon name="cart-shopping" />,
                whatsapp: <Icon name="whatsapp" />,
                store: <Icon name="store" />,
                shield: <Icon name="shield-halved" />,
                check: <Icon name="check" />,
              }}
            />
          ) : (
            <div className="sold card">
              <span className="badge badge-soft">{t.outOfStock}</span>
              <p>
                <strong>{t.soldTitle}</strong> {t.soldText(pp.grade, product.name.split(" — ")[0]!)}
              </p>
              <a className="btn btn-secondary btn-block" href={whatsappLink(t.notifyMessage(pp.grade, product.name.split(" — ")[0]!))}>
                <Icon name="whatsapp" /> {t.notify}
              </a>
            </div>
          )}

          <div className="pdp-meta">
            <span>
              {t.brandLabel} <Link href={`/brands/${product.brandSlug}`}>{product.brand}</Link>
            </span>
            <span>
              {t.categoryLabel} <Link href={`/c/laptops?category=${product.categorySlug}`}>{product.categoryName}</Link>
            </span>
            <span className="pdp-share">
              {t.share}
              <a href={`https://wa.me/?text=${encodeURIComponent(`${product.name} ${absoluteUrl(productHref(product))}`)}`} rel="noopener" aria-label={t.shareOn("WhatsApp")}>
                <Icon name="whatsapp" />
              </a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(absoluteUrl(productHref(product)))}`} rel="noopener">
                Facebook
              </a>
              <a href={`https://x.com/intent/post?url=${encodeURIComponent(absoluteUrl(productHref(product)))}`} rel="noopener">
                X
              </a>
              <button type="button" className="link-plain" data-copy-link data-copied={lang === "sw" ? "Kimenakiliwa" : "Copied"}>
                <Icon name="link" /> {t.copyLink}
              </button>
            </span>
            <CompareToggle productId={product.id} icon={<Icon name="scale-balanced" />} />
          </div>
          <RecordView productId={product.id} />
          {product.description ? <p className="t-small t-body2 pdp-about">{product.description}</p> : null}
          {avail.orderable && CURRENT_PHASE >= 3 ? (
            <Link href="/trade-in" className="card trade-row">
              <Icon name="arrow-right-arrow-left" />
              <span>
                <strong>{t.tradeTitle}</strong> {t.tradeText}
              </span>
              <span className="text-link">{t.valueIt}</span>
            </Link>
          ) : null}

          {!avail.orderable && similar.length ? (
            <div>
              <p className="eyebrow" style={{ color: "var(--muted)", marginBottom: 6 }}>
                {t.similarInStock}
              </p>
              <ul className="similar-rows">
                {similar.slice(0, 3).map((p) => (
                  <li key={p.id}>
                    <span className="mini-well">
                      <ProductImage product={p} sizes="56px" />
                    </span>
                    <span className="similar-text">
                      <Link href={productHref(p)}>
                        {p.name.split(" — ")[0]} · {t.grade} {p.unit?.passport.grade}
                      </Link>
                      <span className="t-small t-muted">{p.name.split(" — ")[1]}</span>
                    </span>
                    <span className="price">{formatKes(currentPrice(p, now))}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      <UnitPassport passport={pp} />

      <SpecsTable product={product} />

      <WorksWith items={worksWith} now={now} />
      <ProductReviews product={product} />

      {similar.length && avail.orderable ? (
        <section className="section" aria-labelledby="similar">
          <h2 className="t-h2" id="similar" style={{ marginBottom: 20 }}>
            {t.similarTitle}
          </h2>
          <div className="shelf">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} now={now} />
            ))}
          </div>
        </section>
      ) : null}

      <JsonLd data={productLd(product, now)} />
    </div>
  );
}
