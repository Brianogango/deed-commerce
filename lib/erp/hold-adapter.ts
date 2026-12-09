import type { CreateOrderRequest, Hold, HoldLine, HoldRequest } from "./commerce-types";

/**
 * The ERP's hold and order bodies (deed-erp lib/commerce/orders.ts) differ a
 * little from the store's own shapes; these translate both ways so the rest
 * of the store keeps one shape.
 *
 * - Deed Care+ is an upgrade option `care:<planId>` here and `careId` there.
 * - The ERP prices Care+ as its own line (`<listing>#care`); the store shows
 *   one line per item whose price includes its upgrades.
 * - The ERP calls the "was" price `listPrice` (campaign or promo code); the
 *   store calls it `referencePrice`.
 * - The ERP takes the delivery address as one line of text.
 */

const CARE = "care:";

export interface ErpHoldBody {
  customerPhone: string;
  customerRef: string;
  method: "mpesa" | "card";
  promoCode?: string;
  lines: { productId: string; unitId?: string; quantity: number; careId?: string }[];
}

export function toErpHoldBody(req: HoldRequest): ErpHoldBody {
  return {
    customerPhone: req.customerPhone,
    customerRef: req.customerRef,
    method: req.method,
    ...(req.promoCode ? { promoCode: req.promoCode } : {}),
    lines: req.lines.map((l) => {
      const care = l.upgradeOptionIds.find((id) => id.startsWith(CARE) && id !== `${CARE}none`);
      return { productId: l.productId, ...(l.unitId ? { unitId: l.unitId } : {}), quantity: l.quantity, ...(care ? { careId: care.slice(CARE.length) } : {}) };
    }),
  };
}

interface ErpHoldLine {
  productId: string;
  unitId?: string;
  quantity: number;
  unitPrice: number;
  listPrice?: number;
  referencePrice?: number;
  campaignId?: string;
  care?: { planId: string; extraMonths: number };
}

export interface ErpHold {
  holdId: string;
  expiresAt: string;
  lines: ErpHoldLine[];
  total: number;
  promoCode?: string;
  discount?: number;
}

export function fromErpHold(h: ErpHold): Hold {
  const lines: HoldLine[] = [];
  const care = new Map<string, number>();
  for (const l of h.lines) if (l.productId.endsWith("#care")) care.set(l.productId.slice(0, -"#care".length), (care.get(l.productId.slice(0, -"#care".length)) ?? 0) + l.unitPrice);
  for (const l of h.lines) {
    if (l.productId.endsWith("#care")) continue;
    const extra = care.get(l.productId) ?? 0;
    const was = l.referencePrice ?? l.listPrice;
    lines.push({
      productId: l.productId,
      ...(l.unitId ? { unitId: l.unitId } : {}),
      quantity: l.quantity,
      unitPrice: l.unitPrice + extra,
      ...(was && was > l.unitPrice ? { referencePrice: was + extra } : {}),
      ...(l.campaignId ? { campaignId: l.campaignId } : {}),
    });
  }
  return { holdId: h.holdId, expiresAt: h.expiresAt, lines, total: h.total, ...(h.promoCode ? { promoCode: h.promoCode, discount: h.discount ?? 0 } : {}) };
}

/** The ERP keeps the delivery address as one line, as a courier reads it. */
export function erpDeliveryAddress(a: Extract<CreateOrderRequest["fulfilment"], { type: "delivery" }>["address"]): string {
  return [a.recipient, a.phone, a.street, a.landmark ? `landmark: ${a.landmark}` : "", a.town, a.county].map((s) => (s ?? "").trim()).filter(Boolean).join(", ");
}

export function toErpOrderBody(req: CreateOrderRequest) {
  return {
    ...req,
    fulfilment: req.fulfilment.type === "delivery" ? { type: "delivery" as const, address: erpDeliveryAddress(req.fulfilment.address), fee: req.fulfilment.fee } : req.fulfilment,
  };
}
