import type { Location, Product } from "./erp/types";
import { type CollectionDay, collectCutoff, earliest, nextCollection, storeHolidays } from "./hours";

/**
 * When something Deed holds can be collected, from the ERP's opening hours (GET /locations),
 * public holidays (lib/hours.ts storeHolidays), where the stock is and the cut-off before closing.
 * Stock at the other location is moved overnight, so it is ready a day later; an upgrade takes a day too.
 */

/** Where Deed holds this product: the renewed unit's location, or each location with stock. */
export function heldAt(p: Product): Array<{ locationId: string; quantity: number }> {
  if (p.unit) return p.unit.available ? [{ locationId: p.unit.locationId, quantity: 1 }] : [];
  return p.stock.filter((s) => s.quantity > 0);
}

/** True when collecting these lines at `locationId` needs stock moved there from the other location. */
export function needsMove(lines: Array<{ product: Product; quantity: number }>, locationId: string): boolean {
  return lines.some((l) => (heldAt(l.product).find((s) => s.locationId === locationId)?.quantity ?? 0) < l.quantity);
}

export interface CollectionContext {
  now?: Date;
  holidays?: readonly string[];
  cutoffMins?: number;
}

export function collectionContext(now: Date = new Date()): Required<CollectionContext> {
  return { now, holidays: storeHolidays(undefined, now), cutoffMins: collectCutoff() };
}

/** The day these lines can be collected at one point (null when its hours aren't set). */
export function collectionAt(point: Pick<Location, "id" | "hours">, lines: Array<{ product: Product; quantity: number }>, extraDays: number, ctx: CollectionContext = {}): CollectionDay | null {
  const prepDays = Math.max(extraDays, needsMove(lines, point.id) ? 1 : 0);
  return nextCollection(point.hours, { ...ctx, prepDays });
}

/** The earliest a product Deed holds can be collected at any shop (the product page and cards). */
export function productCollection(product: Product, shops: Array<Pick<Location, "id" | "hours">>, ctx: CollectionContext = {}): CollectionDay | null {
  return earliest(shops.map((s) => collectionAt(s, [{ product, quantity: 1 }], 0, ctx)));
}
