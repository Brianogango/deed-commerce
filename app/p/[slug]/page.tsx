import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { type BuyOption, BuyOptions } from "@/components/BuyOptions";
import { Icon } from "@/components/Icon";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { RecordView } from "@/components/compare/RecentlyViewed";
import { SaveButton } from "@/components/SaveButton";
import { JsonLd } from "@/components/JsonLd";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { Price } from "@/components/Price";
import { Gallery, InTheBox, Promises, SpecsTable, SummaryTiles, WorksWith } from "@/components/ProductSections";
import { activeCampaign, availability, currentPrice, productHref, totalStock } from "@/lib/catalog";
import { getMenu, getProductBySlug, getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { absoluteUrl, CURRENT_PHASE, site } from "@/lib/site";
import { productLd } from "@/lib/structured-data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getProducts()).filter((p) => p.mode !== "deed_renewed").map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product) return {};
  return {
    title: product.seoTitle ?? product.name,
    description: product.seoDescription ?? `${product.name}: ${product.description} ${formatKes(currentPrice(product))}, VAT included.`,
    alternates: { canonical: productHref(product) },
  };
}

function warrantyLine(p: Product): string {
  if (p.warranty.months === 0) return "None";
  const who = p.warranty.provider === "deed" ? "Deed" : (p.warranty.providerName ?? (p.warranty.provider === "vendor" ? "Supplier" : "Manufacturer"));
  return `${p.warranty.months} months · ${who}`;
}

function returnsLine(p: Product): string {
  if (p.departmentSlug === "software") return "Unused, unactivated";
  if (p.mode === "new_stocked") return "7 days if unopened";
  return "Faulty or not as described";
}

/**
 * New product page: in stock at Deed (A1.8b) or from a partner (A1.8).
 * "In stock at Deed · Collect today" is pre-selected with the stock at each
 * location; a partner option shows its own price and lead time.
 */
export default async function ProductPage({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  if (product.mode === "deed_renewed") permanentRedirect(productHref(product));

  const now = Date.now();
  const [menu, all] = await Promise.all([getMenu(), getProducts()]);
  const department = menu.departments.find((d) => d.slug === product.departmentSlug);
  const avail = availability(product);
  const campaign = activeCampaign(product, now);
  const worksWith = product.worksWith.map((id) => all.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));

  const options: BuyOption[] = [];
  const qty = totalStock(product);
  if (product.mode === "new_stocked") {
    const where = product.stock.filter((s) => s.quantity > 0).map((s) => `${s.quantity} at ${s.locationName.split(",")[0]}`);
    options.push({
      id: "stocked",
      title: "In stock at Deed",
      detail: qty > 0 ? `Collect today · ${where.join(", ")}` : "Out of stock at Deed",
      good: qty > 0,
      price: currentPrice(product, now),
      orderable: qty > 0,
    });
  }
  if (product.vendorOption) {
    const v = product.vendorOption;
    options.push({
      id: "vendor",
      title: "Order from our partner",
      detail: v.orderable ? `Ready in ${v.leadTimeDaysMin}–${v.leadTimeDaysMax} working days · we confirm before you pay` : "Unavailable to order",
      good: false,
      price: v.price,
      orderable: v.orderable,
    });
  }

  const brandWarranty = product.warranty.providerName ?? product.brand;
  const condition = product.mode === "vendor_refurbished" ? "Vendor-refurbished" : "New, sealed box";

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
              <span className="badge badge-outline">Vendor-refurbished</span>
            ) : campaign ? (
              <span className="badge badge-deal">{campaign.campaignName}</span>
            ) : (
              <span className="badge badge-new">New · sealed</span>
            )
          }
        />
          {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
        </div>

        <div className="pdp-info">
          <p className="eyebrow">
            {department?.name ?? product.categoryName} · {product.mode === "vendor_refurbished" ? "Vendor-refurbished" : "New"}
          </p>
          <h1 className="t-h1 pdp-title">{product.name}</h1>
          <div className="pdp-price">
            <Price product={product} size={30} now={now} />
            <span className="t-small t-muted">includes VAT</span>
          </div>
          {product.description ? <p className="t-body2">{product.description}</p> : null}

          <SummaryTiles
            tiles={[
              { label: "Condition", value: condition },
              { label: "Warranty", value: warrantyLine(product) },
              { label: "Returns", value: returnsLine(product) },
            ]}
          />

          {product.mode !== "new_stocked" && product.vendorOption?.orderable ? (
            <div className="notice notice-info">
              <Icon name="shield-halved" />
              <span>This item comes from a partner warehouse. We confirm stock and price with you before you pay, so you never pay for stock that isn&apos;t there.</span>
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
          />
          <p className={`stock stock-${avail.tone}`}>{avail.label}</p>
          <div className="product-actions">
            {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="link" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
            <CompareToggle productId={product.id} icon={<Icon name="scale-balanced" />} />
          </div>
          <RecordView productId={product.id} />

          <Promises
            items={[
              { icon: "shield-halved", title: "Warranty claims come to Deed.", text: product.mode === "new_stocked" ? `Bring it to the shop; we deal with ${brandWarranty} for you and keep you updated by SMS.` : "Bring it to the shop; we take it through our partner's returns process and keep you updated by SMS." },
              ...(product.mode === "new_stocked" ? [{ icon: "truck-fast", title: "Dead on arrival?", text: "Tell us within 7 days and we swap it from stock, no repair wait." }] : [{ icon: "truck-fast", title: "Faulty or not as described?", text: "Tell us and we arrange a refund or replacement through Deed." }]),
              ...(product.mode === "new_stocked" && product.departmentSlug !== "software"
                ? [{ icon: "rotate-left", title: "Changed your mind?", text: "Return it unopened within 7 days for a full refund." }]
                : []),
            ]}
          />
        </div>
      </div>

      <InTheBox product={product} />
      <SpecsTable product={product} />
      <WorksWith items={worksWith} now={now} />
      <ProductReviews product={product} />

      <JsonLd data={productLd(product, now)} />
    </div>
  );
}
