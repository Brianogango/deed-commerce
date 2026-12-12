import { nearMatch } from "../fuzzy";

/**
 * Delivery rates by place, from the ERP (Settings → Online store → Delivery rates): the customer
 * searches for their area at checkout and pays that place's fee. With none served, the store
 * falls back to the flat DELIVERY_FEE_NAIROBI.
 */
export interface DeliveryRate {
  id: string;
  place: string;
  /** KES. VAT is never added to delivery. */
  price: number;
  /** "Same day", "1-2 days". */
  eta: string;
  service: "rider" | "courier";
  serviceLabel: string;
  region: string;
}

export function parseDeliveryRates(raw: unknown): DeliveryRate[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: DeliveryRate[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const v = r as Record<string, unknown>;
    const price = Number(v.price);
    if (typeof v.id !== "string" || !/^[a-z0-9-]{1,70}$/.test(v.id) || typeof v.place !== "string" || !v.place.trim() || !Number.isFinite(price) || price < 0) continue;
    const service = v.service === "courier" ? "courier" : "rider";
    out.push({
      id: v.id,
      place: v.place.trim().slice(0, 80),
      price: Math.round(price),
      eta: typeof v.eta === "string" && v.eta.trim() ? v.eta.trim().slice(0, 30) : service === "rider" ? "Same day" : "2-3 days",
      service,
      serviceLabel: typeof v.serviceLabel === "string" && v.serviceLabel ? v.serviceLabel.slice(0, 30) : service === "rider" ? "Deed rider" : "Courier",
      region: typeof v.region === "string" && v.region.trim() ? v.region.trim().slice(0, 60) : "Other",
    });
  }
  return out;
}

/** Every word must match the place or the region ("kili", "coast nyali"). */
export function matchesRate(r: Pick<DeliveryRate, "place" | "region">, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${r.place} ${r.region}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** For when nothing matches exactly: places a typo away ("kilimni" → Kilimani). */
export function nearRate(r: Pick<DeliveryRate, "place" | "region">, query: string): boolean {
  return nearMatch(query, `${r.place} ${r.region}`);
}

export const cheapestRate = (rates: DeliveryRate[]): number | undefined => (rates.length ? Math.min(...rates.map((r) => r.price)) : undefined);
