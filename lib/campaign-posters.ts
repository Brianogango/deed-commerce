import { activeCampaign, availability, productHref } from "./catalog";
import type { StoreCampaign } from "./erp/client";
import { splitListingId } from "./erp/from-erp";
import type { Product } from "./erp/types";
import { formatKes } from "./format";

export interface ProductPosterCard {
  key: string;
  url: string;
  width: number;
  height: number;
  href: string;
  alt: string;
  /** The product's short name, for the slideshow's tab. */
  label: string;
  campaignName: string;
}

/**
 * The product posters of live campaigns (made in the ERP like the shop's
 * Facebook posts), each linked to that product's offer: the cheapest unit or
 * listing still on sale at its deal price. A poster whose product has sold
 * out, or is no longer on the deal, isn't shown: it would advertise a price
 * the customer can't get.
 */
export function productPosterCards(campaigns: StoreCampaign[], products: Product[], now = Date.now()): ProductPosterCard[] {
  const cards: ProductPosterCard[] = [];
  const seen = new Set<string>();
  for (const c of campaigns) {
    if (!c.live || Date.parse(c.endsAt) <= now) continue;
    for (const poster of c.posters.products) {
      const pid = poster.productId.toLowerCase();
      if (seen.has(pid)) continue;
      const offer = products
        .filter((p) => splitListingId(p.id).productId.toLowerCase() === pid && availability(p).orderable)
        .map((p) => ({ p, deal: activeCampaign(p, now) }))
        .filter((x) => x.deal?.campaignId === c.campaignId)
        .sort((a, b) => a.deal!.dealPrice - b.deal!.dealPrice)[0];
      if (!offer) continue;
      seen.add(pid);
      const name = offer.p.name.split(" — ")[0] ?? offer.p.name;
      cards.push({
        key: `${c.campaignId}:${pid}`,
        url: poster.url,
        width: poster.width,
        height: poster.height,
        href: productHref(offer.p),
        alt: `${name}, ${formatKes(offer.deal!.dealPrice)} (was ${formatKes(offer.deal!.referencePrice)}). ${c.name}.`,
        label: name,
        campaignName: c.name,
      });
    }
  }
  return cards;
}
