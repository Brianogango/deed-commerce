import { expressMinutes, expressLabel } from "@/lib/express";
import { ExpressAvailability } from "@/components/ExpressAvailability";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { type BuyOption, BuyOptions } from "@/components/BuyOptions";
import { Icon } from "@/components/Icon";
import { ProductCategory } from "@/components/ProductCategory";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { RecordView } from "@/components/compare/RecordView";
import { SaveButton } from "@/components/SaveButton";
import { NotifyBack } from "@/components/saved/NotifyBack";
import { JsonLd } from "@/components/JsonLd";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { Price } from "@/components/Price";
import { CompleteSetup, DetailTabs, Gallery, KeySpecs, ProductDetails, Promises, RelatedOptions, SummaryTiles, WorksWith } from "@/components/ProductSections";
import { setupFor } from "@/lib/recommend";
import { shortName } from "@/lib/page-title";
import { activeCampaign, availability, choicesFor, currentPrice, maxOrderable, productHref, totalStock, titleParts } from "@/lib/catalog";
import { getDeliveryRates, getMenu, getProductBySlug, getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { absoluteUrl, CURRENT_PHASE, site } from "@/lib/site";
import { localePath, pageMeta, productShareImage, type Dict } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { productLd } from "@/lib/structured-data";
import { ProductChoices } from "@/components/ProductChoices";
import { CollectWhen } from "@/components/CollectWhen";
import { heldAt } from "@/lib/collection";

// Cached for every visitor; made again at most once a minute, and at once when the ERP reports a change.
export const revalidate = 60;

// Product pages are built on their first visit and then cached, not all at once at build time: a build
// would otherwise ask the ERP for every product in both languages, far beyond its per-key request limit.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/p/[slug]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  const product = await getProductBySlug((await params).slug);
  if (!product) return {};
  return {
    title: product.seoTitle ?? shortName(product.name),
    description: (lang === "en" && product.seoDescription) || t.product.metaDescription(shortName(product.name), product.description, formatKes(currentPrice(product))),
    ...pageMeta(lang, productHref(product), { image: productShareImage(product.images, product.name) }),
  };
}

function warrantyLine(p: Product, t: Dict["product"]): string {
  if (p.warranty.months === 0) return t.none;
  const who = p.warranty.provider === "deed" ? "Deed" : (p.warranty.providerName ?? (p.warranty.provider === "vendor" ? t.supplier : t.manufacturer));
  // A battery with a shorter cover than the product (a UPS) is said beside it, not only in the specifications.
  const battery = p.specs.find((s) => /^battery warranty$/i.test(s.label))?.value;
  return battery ? `${t.months(p.warranty.months, who)} (${t.battery} ${battery})` : t.months(p.warranty.months, who);
}

function returnsLine(p: Product, t: Dict["product"]): string {
  if (p.departmentSlug === "software") return t.returnsSoftware;
  if (p.mode === "new_stocked") return t.returnsNew;
  return t.returnsVendor;
}

/**
 * New product page: in stock at Deed (A1.8b) or from a partner (A1.8).
 * "In stock at Deed · Collect today" is pre-selected with the stock at each
 * location; a partner option shows its own price and lead time.
 */
export default async function ProductPage({ params }: PageProps<"/[lang]/p/[slug]">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.product;
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  // A renewed item belongs under /renewed; a renamed one has a new address. Old links go on to it.
  if (product.mode === "deed_renewed" || product.slug !== slug) permanentRedirect(localePath(lang, productHref(product)));

  const now = Date.now();
  const [menu, all] = await Promise.all([getMenu(), getProducts()]);
  const department = menu.departments.find((d) => d.slug === product.departmentSlug);
  const avail = availability(product, lang);
  const campaign = activeCampaign(product, now);
  // Linked items already offered in "Complete your setup" aren't listed twice.
  const inSetup = new Set(setupFor(product, all, now).map((i) => i.product.id));
  const worksWith = product.worksWith
    .filter((id) => !inSetup.has(id))
    .map((id) => all.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  // One way to buy: Deed's stock when it has some (more than that is ordered in), otherwise ordered in with a ready date.
  // The customer is never told where an ordered-in item comes from.
  const options: BuyOption[] = [];
  const qty = product.mode === "new_stocked" ? totalStock(product) : 0;
  const v = product.vendorOption;
  const minutes = v?.orderable && v.maxQty !== 0 ? expressMinutes(v) : null;
  if (qty > 0) {
    const where = product.stock.filter((s) => s.quantity > 0).map((s) => t.atLocation(s.quantity, s.locationName.split(",")[0]!));
    options.push({ id: "stocked", title: t.inStockAtDeed, detail: where.join(", "), good: true, price: currentPrice(product, now), orderable: true });
  } else if (v?.orderable && v.maxQty !== 0) {
    options.push({ id: "vendor", title: t.fromPartner, detail: minutes ? expressLabel(lang, minutes).short : t.partnerDetail(v.leadTimeDaysMin, v.leadTimeDaysMax), good: false, price: v.price, orderable: true });
  } else if (product.mode === "new_stocked" && !v) {
    options.push({ id: "stocked", title: t.inStockAtDeed, detail: t.outAtDeed, good: false, price: currentPrice(product, now), orderable: false });
  }
  // The same item in other colours or lengths: picked here, each with its own photo, price and stock.
  const choices = choicesFor(product, all, now);
  const askForPrice = Boolean(v && (!v.orderable || v.maxQty === 0) && qty === 0);

  const brandWarranty = product.warranty.providerName ?? product.brand;
  const condition = product.mode === "vendor_refurbished" ? t.vendorRefurbished : t.newSealedBox;

  return (
    <div className="container">
      <Breadcrumbs
        items={[
          ...(department ? [{ name: department.name, href: `/c/${department.slug}` }] : []),
          { name: product.categoryName, href: `/c/${product.departmentSlug}?category=${product.categorySlug}` },
          { name: product.name.split(" — ")[0]!, href: productHref(product) },
        ]}
      />

      <div className="pdp">
        <div className="gallery-wrap">
        <Gallery
          product={product}
          badge={
            product.mode === "vendor_refurbished" ? (
              <span className="badge badge-outline">{t.vendorRefurbished}</span>
            ) : campaign ? (
              <span className="badge badge-deal">{campaign.campaignName}</span>
            ) : (
              <span className="badge badge-new">{t.newSealed}</span>
            )
          }
        />
          {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
        </div>

        <div className="pdp-info">
          <p className="eyebrow">
            {department?.name ?? product.categoryName} · {product.mode === "vendor_refurbished" ? t.vendorRefurbished : t.isNew}
          </p>
          {/* The model as the heading, the build once under it (the full name stays the page title). */}
          <h1 className="t-h1 pdp-title">
            {titleParts(product.name).model}
            {titleParts(product.name).build ? <span className="pdp-build">{titleParts(product.name).build}</span> : null}
          </h1>
          <div className="pdp-price">
            <Price product={product} size={30} now={now} />
            {!askForPrice && <span className="price-vat">{t.excludesVat}</span>}
          </div>
          {choices ? <ProductChoices set={choices} current={product.id} now={now} t={t} /> : null}
          <KeySpecs product={product} />

          <SummaryTiles
            tiles={[
              { label: t.condition, value: condition },
              { label: t.warranty, value: warrantyLine(product, t) },
              { label: t.returns, value: returnsLine(product, t) },
            ]}
          />

          <BuyOptions
            options={options}
            productId={product.id}
            productName={product.name}
            pageUrl={absoluteUrl(productHref(product))}
            whatsappNumber={site.whatsapp}
            maxQuantity={maxOrderable(product)}
            stockQty={qty}
            held={heldAt(product)}
            orderIn={v?.orderable ? { price: v.price, days: minutes ? "express" : v.leadTimeDaysMin === v.leadTimeDaysMax ? `${v.leadTimeDaysMax}` : `${v.leadTimeDaysMin}–${v.leadTimeDaysMax}` } : undefined}
            askForPrice={askForPrice}
            commerce={CURRENT_PHASE >= 2}
            icons={{ whatsapp: <Icon name="whatsapp" />, cart: <Icon name="cart-shopping" /> }}
            t={d.buy}
          />
          <p className={`stock stock-${avail.tone}`}>{avail.collectToday ? <CollectWhen stock={heldAt(product)} template={`${avail.label} · {when}`} fallback={avail.label} /> : minutes ? <ExpressAvailability minutes={minutes} /> : avail.label}</p>
          {/* Sold out with nothing to order in: ask for a text when it's back, rather than a dead end. */}
          {!avail.orderable && !askForPrice && CURRENT_PHASE >= 2 ? (
            <div id="notify" className="notify-anchor">
              <NotifyBack productId={product.id} icon={<Icon name="bell" />} />
            </div>
          ) : null}
          <div className="product-actions">
            {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="link" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
            <CompareToggle productId={product.id} icon={<Icon name="scale-balanced" />} />
            <ProductCategory product={product} department={department} lang={lang} />
          </div>
          <RecordView productId={product.id} />

          <Promises
            items={[
              { icon: "shield-halved", title: t.claimsTitle, text: product.mode === "new_stocked" && product.warranty.provider === "manufacturer" ? t.claimsNew(brandWarranty) : t.claimsPartner },
              ...(product.mode === "new_stocked" ? [{ icon: "truck-fast", title: t.doaTitle, text: t.doaText }] : [{ icon: "truck-fast", title: t.faultyTitle, text: t.faultyText }]),
              ...(product.mode === "new_stocked" && product.departmentSlug !== "software"
                ? [{ icon: "rotate-left", title: t.mindTitle, text: t.mindText }]
                : []),
            ]}
          />
        </div>
      </div>

      <CompleteSetup product={product} all={all} now={now} />
      <DetailTabs details={<ProductDetails product={product} />} reviews={<ProductReviews product={product} />} />
      <WorksWith items={worksWith} now={now} />
      <RelatedOptions product={product} all={all} now={now} />

      <JsonLd data={productLd(product, now, await getDeliveryRates().catch(() => []))} />
    </div>
  );
}
