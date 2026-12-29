import { splitListingId } from "./erp/from-erp";

/**
 * Which unit left the shop (order.units_assigned, and order.status_changed when
 * the ERP already knows): a product bought by quantity has no unit at checkout,
 * so the store learns its serial only when staff deliver it in the ERP. The unit
 * id is what the warranty certificate link is asked for by.
 */
export interface ErpOrderUnit {
  productId: string;
  unitId: string;
  serialMasked?: string;
}

const ID = /^[A-Za-z0-9_-]{1,80}$/;

/** The units in an ERP event, with anything malformed dropped. */
export function parseOrderUnits(raw: unknown): ErpOrderUnit[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ErpOrderUnit[] = [];
  for (const u of raw.slice(0, 200)) {
    if (!u || typeof u !== "object") continue;
    const r = u as Record<string, unknown>;
    const productId = typeof r.product_id === "string" ? r.product_id : "";
    const unitId = typeof r.unit_id === "string" ? r.unit_id : "";
    if (!ID.test(productId) || !ID.test(unitId) || seen.has(unitId)) continue;
    seen.add(unitId);
    // Masked by the ERP (e.g. ••••7F2Q); kept short and free of markup.
    const masked = typeof r.serial_masked === "string" ? r.serial_masked.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 24) : "";
    out.push({ productId, unitId, ...(masked ? { serialMasked: masked } : {}) });
  }
  return out;
}

interface Line {
  id: string;
  erpProductId: string;
  erpUnitId: string | null;
  quantity: number;
}

/**
 * Gives each order line that has no unit yet the unit(s) delivered for its product.
 * A line bought as a listed unit keeps its own and takes it out of the pool; a line
 * of several takes up to its quantity, the first as its unit and all in the serial text.
 */
export function assignOrderUnits(lines: Line[], units: ErpOrderUnit[]): Array<{ id: string; erpUnitId: string; serialMasked: string | null }> {
  const taken = new Set(lines.map((l) => l.erpUnitId).filter((v): v is string => Boolean(v)));
  const out: Array<{ id: string; erpUnitId: string; serialMasked: string | null }> = [];
  for (const line of lines) {
    if (line.erpUnitId) continue;
    const product = splitListingId(line.erpProductId).productId;
    const mine = units.filter((u) => u.productId === product && !taken.has(u.unitId)).slice(0, Math.max(1, line.quantity));
    if (!mine.length) continue;
    for (const u of mine) taken.add(u.unitId);
    const masks = mine.map((u) => u.serialMasked).filter((v): v is string => Boolean(v));
    const shown = masks.slice(0, 3).join(", ") + (masks.length > 3 ? ` +${masks.length - 3}` : "");
    out.push({ id: line.id, erpUnitId: mine[0]!.unitId, serialMasked: shown || null });
  }
  return out;
}
