import { confirmedExpress } from "./express";
import { activeCampaign, availability, currentPrice, productHref } from "./catalog";
import type { Product } from "./erp/types";
import { renewedName } from "./page-title";
import { makerCodes } from "./product-codes";
import { absoluteUrl, site } from "./site";

/**
 * Google Merchant Center product feed (Phase 4, §17). Built from the same
 * public catalogue data as the product pages: selling price (and the deal
 * price with its dates), availability, condition and brand. No cost, supplier
 * or vendor names (§10, §18.4). Held partner offers and sold units are left
 * out, so an unapproved price can never reach a shopping ad (§4).
 */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const money = (kes: number) => `${kes.toFixed(2)} KES`;
const tag = (name: string, value: string | number | undefined) => (value === undefined || value === "" ? "" : `<g:${name}>${esc(String(value))}</g:${name}>`);

export interface FeedItem {
  id: string;
  title: string;
  description: string;
  link: string;
  image?: string;
  extraImages: string[];
  availability: "in_stock" | "out_of_stock" | "backorder";
  availabilityDate?: string;
  price: number;
  salePrice?: number;
  saleDates?: string;
  condition: "new" | "refurbished";
  /** Left out for unbranded goods: "Generic" is not a brand. */
  brand?: string;
  gtin?: string;
  mpn?: string;
  /** False only when the maker gave it no code at all (unbranded goods); otherwise left unsaid. */
  noIdentifiers: boolean;
  productType: string;
}

/**
 * Why a product can't go to Merchant Center yet. Google disapproves items with
 * no image or no price, and too many disapprovals can suspend the account, so
 * those wait in the ERP until the photo or price is added.
 */
export function feedGap(p: Product, now = Date.now()): "no_photo" | "no_price" | null {
  if (!(currentPrice(p, now) > 0)) return "no_price";
  if (!p.images.some((i) => i.url)) return "no_photo";
  return null;
}

export function feedItems(products: Product[], now = Date.now()): FeedItem[] {
  const items: FeedItem[] = [];
  for (const p of products) {
    if (feedGap(p, now)) continue;
    const a = availability(p);
    const vendor = p.mode === "new_vendor" || p.mode === "vendor_refurbished";
    // Sold renewed units and held partner offers are not offered at all.
    if (p.mode === "deed_renewed" && !a.orderable) continue;
    if (vendor && !a.orderable) continue;
    if (p.departmentSlug === "software") continue; // licences are sold in-store with set-up help

    const deal = activeCampaign(p, now);
    const status: FeedItem["availability"] = !a.orderable ? "out_of_stock" : !a.collectToday && !confirmedExpress(p.vendorOption) ? "backorder" : "in_stock";
    const title = p.unit ? `${renewedName(p)}, Refurbished Grade ${p.unit.passport.grade}` : p.name;
    const facts = p.unit
      ? `Deed-tested renewed laptop, Grade ${p.unit.passport.grade}, battery health ${p.unit.passport.batteryHealthPct}%, ${p.unit.passport.checks.filter((c) => c.passed).length} of ${p.unit.passport.checks.length} checks passed. ${p.warranty.months}-month Deed warranty.`
      : `${p.warranty.months ? `${p.warranty.months}-month ${p.warranty.provider === "manufacturer" ? "manufacturer" : "Deed"} warranty, claims handled by Deed. ` : ""}`;
    const codes = makerCodes(p);
    const images = p.images.filter((i) => i.url).map((i) => (i.url.startsWith("http") ? i.url : absoluteUrl(i.url)));
    items.push({
      id: p.id,
      title: title.slice(0, 150),
      description: `${p.description || p.keySpecs.join(" · ")} ${facts} Prices exclude VAT.`.replace(/\s+/g, " ").trim().slice(0, 5000),
      link: absoluteUrl(productHref(p)),
      image: images[0],
      extraImages: images.slice(1, 11),
      availability: status,
      availabilityDate: status === "backorder" ? new Date(now + (p.vendorOption?.leadTimeDaysMax ?? 7) * 86_400_000).toISOString() : undefined,
      price: deal ? deal.referencePrice : currentPrice(p, now),
      salePrice: deal ? deal.dealPrice : undefined,
      saleDates: deal ? `${deal.startsAt}/${deal.endsAt}` : undefined,
      condition: p.mode === "deed_renewed" || p.mode === "vendor_refurbished" ? "refurbished" : "new",
      ...codes,
      noIdentifiers: !codes.brand && !codes.gtin && !codes.mpn,
      productType: `${p.departmentSlug.replace(/-/g, " ")} > ${p.categoryName}`,
    });
  }
  // One model number on several listings (a mouse in five colours) names none of them: Google treats it as the same item.
  const uses = new Map<string, number>();
  for (const x of items) if (x.mpn) uses.set(`${x.brand}|${x.mpn}`, (uses.get(`${x.brand}|${x.mpn}`) ?? 0) + 1);
  for (const x of items) if (x.mpn && uses.get(`${x.brand}|${x.mpn}`)! > 1) delete x.mpn;
  return items;
}

export function merchantFeedXml(products: Product[], now = Date.now()): string {
  // No delivery price here: it depends on the place (from about KES 100), and Google can't name places in Kenya.
  // One figure for everywhere was wrong for nearly everyone; set delivery in Merchant Center instead.
  const body = feedItems(products, now)
    .map((i) =>
      [
        "<item>",
        tag("id", i.id),
        `<title>${esc(i.title)}</title>`,
        `<description>${esc(i.description)}</description>`,
        `<link>${esc(i.link)}</link>`,
        tag("image_link", i.image),
        ...i.extraImages.map((u) => tag("additional_image_link", u)),
        tag("availability", i.availability),
        tag("availability_date", i.availabilityDate),
        tag("price", money(i.price)),
        i.salePrice !== undefined ? tag("sale_price", money(i.salePrice)) : "",
        tag("sale_price_effective_date", i.saleDates),
        tag("condition", i.condition),
        tag("brand", i.brand),
        tag("gtin", i.gtin),
        tag("mpn", i.mpn),
        i.noIdentifiers ? tag("identifier_exists", "no") : "",
        tag("product_type", i.productType),
        "</item>",
      ]
        .filter(Boolean)
        .join(""),
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${esc(site.name)}</title>
<link>${esc(absoluteUrl("/"))}</link>
<description>${esc(site.description)}</description>
${body}
</channel>
</rss>
`;
}
