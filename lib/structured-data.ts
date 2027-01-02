import { termText } from "@/lib/term";
import { activeCampaign, availability, conditionLabel, currentPrice, productHref } from "./catalog";
import { hasBrand } from "@/lib/erp/from-erp";
import { shopRules } from "@/lib/shop-rules";
import type { Location, Product } from "./erp/types";
import type { DeliveryRate } from "./erp/delivery-rates";
import { renewedName } from "./page-title";
import { makerCodes } from "./product-codes";
import { absoluteUrl, site } from "./site";

const DELIVERY_FEE = Number(process.env.DELIVERY_FEE_NAIROBI ?? 350);

/** ERP photos can be full addresses (ERP or CDN) or paths on this site; structured data needs full ones. */
function fullUrl(url: string): string {
  return /^https?:\/\//.test(url) ? url : absoluteUrl(url);
}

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
    contactPoint: { "@type": "ContactPoint", contactType: "customer service", telephone: `+${site.whatsapp}`, email: site.email, areaServed: "KE", availableLanguage: ["en", "sw"] },
    areaServed: { "@type": "Country", name: "Kenya" },
    sameAs: site.social.map((s) => s.url),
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

/** §8: renewed, any reason; new sealed, unopened (days: lib/shop-rules.ts). Vendor terms vary and are shown on the page. */
function returnPolicy(days: number): Json {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "KE",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: days,
    returnMethod: "https://schema.org/ReturnInStore",
    returnFees: "https://schema.org/FreeReturn",
  };
}

/** "Same day" is 0, "Next day" 1, "1-2 days" 2. Null when it can't be read. */
function etaDays(eta: string): number | null {
  if (/same\s*day/i.test(eta)) return 0;
  if (/next\s*day|overnight/i.test(eta)) return 1;
  const n = eta.match(/\d+/g);
  return n && /day/i.test(eta) ? Math.max(...n.map(Number)) : null;
}

/**
 * What delivery costs, from the ERP's own list of places: the range across Kenya, since Google has no Kenyan
 * regions to name. With no list, the flat fee; with neither, nothing is said. Never "free" by accident: an
 * unset fee once told Google that every delivery cost KES 0.
 */
function shippingLd(rates: DeliveryRate[], maxHandling: number): Json | null {
  const fees = rates.map((r) => r.price).filter((n) => n > 0);
  if (!fees.length && !(DELIVERY_FEE > 0)) return null;
  const [min, max] = fees.length ? [Math.min(...fees), Math.max(...fees)] : [DELIVERY_FEE, DELIVERY_FEE];
  const days = Math.max(1, ...rates.map((r) => etaDays(r.eta) ?? 0));
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", ...(min === max ? { value: max } : { minValue: min, maxValue: max }), currency: "KES" },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "KE" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: maxHandling, unitCode: "DAY" },
      transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: days, unitCode: "DAY" },
    },
  };
}

export function productLd(p: Product, now?: number, rates: DeliveryRate[] = []): Json {
  const avail = availability(p);
  const campaign = activeCampaign(p, now);
  const url = absoluteUrl(productHref(p));
  const codes = makerCodes(p);
  // Express items are still at the supplier and wait for a stock check, so search engines read them as a backorder.
  const canShip = avail.collectToday;
  const shipping = shippingLd(rates, canShip ? 1 : p.vendorOption?.leadTimeDaysMax ?? 5);
  const offer: Json = {
    "@type": "Offer",
    url,
    priceCurrency: "KES",
    price: currentPrice(p, now),
    itemCondition: p.mode === "deed_renewed" || p.mode === "vendor_refurbished" ? "https://schema.org/RefurbishedCondition" : "https://schema.org/NewCondition",
    availability: canShip
      ? "https://schema.org/InStock"
      : avail.orderable
        ? "https://schema.org/BackOrder"
        : p.mode === "deed_renewed"
          ? "https://schema.org/SoldOut"
          : "https://schema.org/OutOfStock",
    seller: { "@id": absoluteUrl("/#organization") },
    hasMerchantReturnPolicy: returnPolicy(p.mode === "deed_renewed" ? shopRules().renewedReturnDays : shopRules().newReturnDays),
    ...(shipping ? { shippingDetails: shipping } : {}),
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
    name: p.unit ? renewedName(p) : p.name,
    ...(codes.mpn ? { mpn: codes.mpn } : {}),
    ...(codes.gtin ? { gtin: codes.gtin } : {}),
    description: p.description || p.seoDescription,
    ...(hasBrand(p) ? { brand: { "@type": "Brand", name: p.brand } } : {}),
    category: p.categoryName,
    sku: p.id,
    url,
    // "Ask for a price" shows no price on the page, so none is given to search engines either.
    ...(!avail.askForPrice && currentPrice(p, now) > 0 ? { offers: offer } : {}),
    additionalProperty: [
      ...p.specs.map((s) => ({ "@type": "PropertyValue", name: s.label, value: s.value })),
      { "@type": "PropertyValue", name: "Condition", value: conditionLabel(p) },
      {
        "@type": "PropertyValue",
        name: "Warranty",
        value: p.warranty.months > 0 ? `${termText(p.warranty.months)}, ${p.warranty.provider === "deed" ? "Deed" : p.warranty.providerName ?? p.warranty.provider}` : "None",
      },
    ],
  };
  if (p.images.length) ld.image = p.images.map((i) => fullUrl(i.url));
  if (p.rating) ld.aggregateRating = { "@type": "AggregateRating", ratingValue: p.rating.average, reviewCount: p.rating.count };
  if (p.unit) {
    const pp = p.unit.passport;
    (ld.additionalProperty as Json[]).push(
      { "@type": "PropertyValue", name: "Deed grade", value: pp.grade },
      { "@type": "PropertyValue", name: "Battery health", value: `${pp.batteryHealthPct}%` },
      ...(pp.storageHealthPct != null ? [{ "@type": "PropertyValue", name: "Storage health", value: `${pp.storageHealthPct}%` }] : []),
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

/** `href` turns a product's path into this page's language (Kiswahili lists link to the /sw pages). */
export function itemListLd(products: Product[], href: (path: string) => string = (path) => path): Json {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(href(productHref(p))), name: p.name })),
  };
}

const DAY: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const WEEK = Object.values(DAY);

/** "Mon–Fri" / "08:30–18:30" into schema.org opening hours; "Closed" and anything unreadable are left out. */
export function openingHoursLd(hours: Location["hours"]): Json[] {
  const out: Json[] = [];
  for (const h of hours) {
    const time = h.hours.match(/^\s*(\d{1,2})[:.](\d{2})\s*[–-]\s*(\d{1,2})[:.](\d{2})\s*$/);
    if (!time) continue;
    const days: string[] = [];
    for (const part of h.days.split(/\s*,\s*/)) {
      const [a, b] = part.split(/\s*[–-]\s*/).map((d) => DAY[d.trim().slice(0, 3).toLowerCase()]);
      if (!a) continue;
      if (!b) days.push(a);
      else for (let i = WEEK.indexOf(a); ; i = (i + 1) % 7) {
        days.push(WEEK[i]!);
        if (WEEK[i] === b || days.length >= 7) break;
      }
    }
    if (!days.length) continue;
    const [, oh = "", om = "", ch = "", cm = ""] = time;
    out.push({ "@type": "OpeningHoursSpecification", dayOfWeek: days, opens: `${oh.padStart(2, "0")}:${om}`, closes: `${ch.padStart(2, "0")}:${cm}` });
  }
  return out;
}

/**
 * The shops customers can walk into, as local businesses (Google Maps and "near me" searches). Only shops whose
 * address and map pin are set: a point listed by name only (STORE_LOCATIONS not filled in) or the warehouse is left out.
 */
export function storesLd(locations: Location[]): Json[] {
  return locations
    .filter((l) => l.kind === "shop" && !/warehouse/i.test(`${l.id} ${l.name}`) && l.lat !== 0 && l.lng !== 0 && l.address.trim() !== l.town.trim())
    .map((l) => ({
      "@context": "https://schema.org",
      "@type": "ComputerStore",
      "@id": absoluteUrl(`/#store-${l.id}`),
      name: `${site.name}, ${l.name}`,
      url: site.url,
      image: absoluteUrl("/brand/og.png"),
      logo: absoluteUrl("/brand/deed-logo-navy.png"),
      telephone: `+${site.whatsapp}`,
      email: site.email,
      priceRange: "KES",
      currenciesAccepted: "KES",
      paymentAccepted: "M-Pesa, card, cash",
      address: { "@type": "PostalAddress", streetAddress: l.address, addressLocality: l.town, addressCountry: "KE" },
      geo: { "@type": "GeoCoordinates", latitude: l.lat, longitude: l.lng },
      hasMap: `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`,
      openingHoursSpecification: openingHoursLd(l.hours),
      parentOrganization: { "@id": absoluteUrl("/#organization") },
    }));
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
