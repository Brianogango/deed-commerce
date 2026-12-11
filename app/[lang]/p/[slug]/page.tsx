import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { type BuyOption, BuyOptions } from "@/components/BuyOptions";
import { Icon } from "@/components/Icon";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { RecordView } from "@/components/compare/RecordView";
import { SaveButton } from "@/components/SaveButton";
import { JsonLd } from "@/components/JsonLd";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { Price } from "@/components/Price";
import { CompleteSetup, DetailTabs, Gallery, KeySpecs, ProductDetails, Promises, RelatedOptions, SummaryTiles, WorksWith } from "@/components/ProductSections";
import { setupFor } from "@/lib/recommend";
import { activeCampaign, availability, currentPrice, productHref, totalStock } from "@/lib/catalog";
import { getMenu, getProductBySlug, getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { absoluteUrl, CURRENT_PHASE, site } from "@/lib/site";
import { pageMeta, productShareImage, type Dict } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { productLd } from "@/lib/structured-data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getProducts()).filter((p) => p.mode !== "deed_renewed").map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/p/[slug]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  const product = await getProductBySlug((await params).slug);
  if (!product) return {};
  return {
    title: product.seoTitle ?? product.name,
    description: (lang === "en" && product.seoDescription) || t.product.metaDescription(product.name, product.description, formatKes(currentPrice(product))),
    ...pageMeta(lang, productHref(product), { image: productShareImage(product.images, product.name) }),
  };
}

function warrantyLine(p: Product, t: Dict["product"]): string {
  if (p.warranty.months === 0) return t.none;
  const who = p.warranty.provider === "deed" ? "Deed" : (p.warranty.providerName ?? (p.warranty.provider === "vendor" ? t.supplier : t.manufacturer));
  return t.months(p.warranty.months, who);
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
  if (product.mode === "deed_renewed") permanentRedirect(productHref(product));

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

  const options: BuyOption[] = [];
  const qty = totalStock(product);
  if (product.mode === "new_stocked") {
    const where = product.stock.filter((s) => s.quantity > 0).map((s) => t.atLocation(s.quantity, s.locationName.split(",")[0]!));
    options.push({
      id: "stocked",
      title: t.inStockAtDeed,
      detail: qty > 0 ? t.collectTodayAt(where.join(", ")) : t.outAtDeed,
      good: qty > 0,
      price: currentPrice(product, now),
      orderable: qty > 0,
    });
  }
  if (product.vendorOption) {
    const v = product.vendorOption;
    options.push({
      id: "vendor",
      title: t.fromPartner,
      detail: v.orderable ? t.partnerDetail(v.leadTimeDaysMin, v.leadTimeDaysMax) : t.unavailable,
      good: false,
      price: v.price,
      orderable: v.orderable,
    });
  }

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
          <h1 className="t-h1 pdp-title">{product.name}</h1>
          <div className="pdp-price">
            <Price product={product} size={30} now={now} />
            <span className="t-small t-muted">{t.includesVat}</span>
          </div>
          <KeySpecs product={product} />

          <SummaryTiles
            tiles={[
              { label: t.condition, value: condition },
              { label: t.warranty, value: warrantyLine(product, t) },
              { label: t.returns, value: returnsLine(product, t) },
            ]}
          />

          {product.mode !== "new_stocked" && product.vendorOption?.orderable ? (
            <div className="notice notice-info">
              <Icon name="shield-halved" />
              <span>{t.partnerNote}</span>
            </div>
          ) : null}

          <BuyOptions
            options={options}
            productId={product.id}
            productName={product.name}
            pageUrl={absoluteUrl(productHref(product))}
            whatsappNumber={site.whatsapp}
            maxQuantity={Math.min(10, qty)}
            commerce={CURRENT_PHASE >= 2}
            reserveHref={CURRENT_PHASE >= 3 && product.vendorOption?.orderable ? `/reserve/${product.slug}` : undefined}
            icons={{ whatsapp: <Icon name="whatsapp" />, cart: <Icon name="cart-shopping" /> }}
            t={d.buy}
          />
          <p className={`stock stock-${avail.tone}`}>{avail.label}</p>
          <div className="product-actions">
            {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="link" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
            <CompareToggle productId={product.id} icon={<Icon name="scale-balanced" />} />
          </div>
          <RecordView productId={product.id} />

          <Promises
            items={[
              { icon: "shield-halved", title: t.claimsTitle, text: product.mode === "new_stocked" ? t.claimsNew(brandWarranty) : t.claimsPartner },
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

      <JsonLd data={productLd(product, now)} />
    </div>
  );
}
