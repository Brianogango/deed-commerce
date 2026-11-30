import { activeCampaign, availability, conditionLabel, currentPrice, productHref } from "./catalog";
import type { Product } from "./erp/types";
import { absoluteUrl, site } from "./site";

/**
 * schema.org structured data (§17): Organization, WebSite, Product and Offer
 * (price in KES, stock, renewed or new condition, warranty, returns), Service,
 * Breadcrumb. Only public data (§10) is used.
 */

type Json = Record<string, unknown>;

export function organizationLd(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": absoluteUrl("/#organization"),
    name: site.name,
    url: site.url,
    logo: absoluteUrl("/brand/deed-logo-navy.png"),
    email: site.email,
    areaServed: { "@type": "Country", name: "Kenya" },
    sameAs: [`https://www.instagram.com/${site.social.instagram}`, `https://www.tiktok.com/@${site.social.tiktok}`],
  };
}

export function websiteLd(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": absoluteUrl("/#website"),
    name: site.name,
    url: site.url,
    publisher: { "@id": absoluteUrl("/#organization") },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: absoluteUrl("/search?q={search_term_string}") },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbLd(items: { name: string; href: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.href),
    })),
  };
}

/** §8: renewed, 7 days for any reason; new sealed, 7 days unopened. Vendor terms vary and are shown on the page. */
function returnPolicy(): Json {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "KE",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: 7,
    returnMethod: "https://schema.org/ReturnInStore",
    returnFees: "https://schema.org/FreeReturn",
  };
}

export function productLd(p: Product, now?: number): Json {
  const avail = availability(p);
  const campaign = activeCampaign(p, now);
  const url = absoluteUrl(productHref(p));
  const offer: Json = {
    "@type": "Offer",
    url,
    priceCurrency: "KES",
    price: currentPrice(p, now),
    itemCondition: p.mode === "deed_renewed" || p.mode === "vendor_refurbished" ? "https://schema.org/RefurbishedCondition" : "https://schema.org/NewCondition",
    availability: avail.collectToday
      ? "https://schema.org/InStock"
      : avail.orderable
        ? "https://schema.org/BackOrder"
        : p.mode === "deed_renewed"
          ? "https://schema.org/SoldOut"
          : "https://schema.org/OutOfStock",
    seller: { "@id": absoluteUrl("/#organization") },
    hasMerchantReturnPolicy: returnPolicy(),
    shippingDetails: {
      "@type": "OfferShippingDetails",
      shippingDestination: { "@type": "DefinedRegion", addressCountry: "KE" },
      deliveryTime: {
        "@type": "ShippingDeliveryTime",
        handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: avail.collectToday ? 1 : 5, unitCode: "DAY" },
      },
    },
  };
  if (campaign) {
    offer.priceValidUntil = campaign.endsAt.slice(0, 10);
    offer.priceSpecification = {
      "@type": "UnitPriceSpecification",
      priceType: "https://schema.org/StrikethroughPrice",
      price: campaign.referencePrice,
      priceCurrency: "KES",
    };
  }

  const ld: Json = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: p.name,
    description: p.description || p.seoDescription,
    brand: { "@type": "Brand", name: p.brand },
    category: p.categoryName,
    sku: p.id,
    url,
    offers: offer,
    additionalProperty: [
      ...p.specs.map((s) => ({ "@type": "PropertyValue", name: s.label, value: s.value })),
      { "@type": "PropertyValue", name: "Condition", value: conditionLabel(p) },
      {
        "@type": "PropertyValue",
        name: "Warranty",
        value: p.warranty.months > 0 ? `${p.warranty.months} months, ${p.warranty.provider === "deed" ? "Deed" : p.warranty.providerName ?? p.warranty.provider}` : "None",
      },
    ],
  };
  if (p.images.length) ld.image = p.images.map((i) => i.url);
  if (p.rating) ld.aggregateRating = { "@type": "AggregateRating", ratingValue: p.rating.average, reviewCount: p.rating.count };
  if (p.unit) {
    const pp = p.unit.passport;
    (ld.additionalProperty as Json[]).push(
      { "@type": "PropertyValue", name: "Deed grade", value: pp.grade },
      { "@type": "PropertyValue", name: "Battery health", value: `${pp.batteryHealthPct}%` },
      { "@type": "PropertyValue", name: "Storage health", value: `${pp.storageHealthPct}%` },
      { "@type": "PropertyValue", name: "Checks passed", value: `${pp.checks.filter((c) => c.passed).length} of ${pp.checks.length}` },
      { "@type": "PropertyValue", name: "Serial (masked)", value: pp.serialMasked },
    );
  }
  return ld;
}

export function serviceLd(name: string, description: string, path: string): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name,
    description,
    url: absoluteUrl(path),
    provider: { "@id": absoluteUrl("/#organization") },
    areaServed: { "@type": "City", name: "Nairobi" },
  };
}

export function itemListLd(products: Product[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(productHref(p)), name: p.name })),
  };
}

/** Answer pages and buying guides (Phase 4): Article with real modified dates, plus their FAQ. */
export function articleLd(input: { title: string; description: string; path: string; published: string; modified: string }): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.title,
    description: input.description,
    mainEntityOfPage: absoluteUrl(input.path),
    datePublished: input.published,
    dateModified: input.modified,
    author: { "@type": "Organization", name: site.name, url: absoluteUrl("/") },
    publisher: { "@type": "Organization", name: site.name, logo: { "@type": "ImageObject", url: absoluteUrl("/brand/deed-mark-navy.png") } },
    inLanguage: "en-KE",
  };
}

export function faqLd(faqs: { q: string; a: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
