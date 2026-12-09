import "server-only";

import { erpCall, erpCallOrRefusal } from "./call";
import { toErpHoldBody } from "./hold-adapter";
import type { HoldRequest } from "./commerce-types";

/**
 * Promo codes (A2.2) and Deed Care+ after the sale (A3.5). The ERP owns both:
 * staff make codes in E-commerce → Promotions, and the months go on the
 * e-warranty only once the ERP books the payment.
 */

export type PromoCheck =
  | { valid: true; code: string; description: string; discount: number; total: number; lines: { productId: string; unitId?: string; quantity: number; unitPrice: number; discount: number }[] }
  | { valid: false; code: string; reason: string; message: string };

/** POST /promo-codes/check: "Apply" in the cart. Nothing is used until the hold carries the code. */
export async function checkPromoCode(code: string, cart: Omit<HoldRequest, "promoCode" | "method"> & { method?: HoldRequest["method"] }): Promise<PromoCheck> {
  const body = toErpHoldBody({ ...cart, method: cart.method ?? "mpesa" });
  const r = await erpCallOrRefusal<PromoCheck>("POST", "/promo-codes/check", { ...body, code });
  if (r.ok) return r.data;
  return { valid: false, code, reason: "unknown", message: r.error ?? "That code can't be used." };
}

export interface CareExtensionOffer { planId: string; name: string; extraMonths: number; totalMonths: number; price: number; newEndDate: string; perks: string[] }
export interface ErpWarranty {
  id: string;
  ref: string;
  productName: string;
  serialMasked: string | null;
  startDate: string;
  endDate: string;
  months: number;
  status: string;
  careExtended: boolean;
  certificateUrl: string | null;
  extensions: CareExtensionOffer[];
}

/** GET /warranties?phone=: every e-warranty on the customer's number (online, shop and POS sales). */
export async function getWarranties(phone: string): Promise<ErpWarranty[]> {
  const data = await erpCall<ErpWarranty[] | { items: ErpWarranty[] } | null>("GET", `/warranties?phone=${encodeURIComponent(phone)}`);
  if (!data) return [];
  return Array.isArray(data) ? data : data.items ?? [];
}

/**
 * POST /warranties/{id}/extensions: an order for the plan, paid like any
 * other order (by its erpOrderId) within 30 minutes.
 */
export async function buyCareExtension(input: { warrantyId: string; phone: string; planId: string; storeOrderNumber: string; idempotencyKey: string }) {
  return erpCallOrRefusal<{ erpOrderId: string; total: number; payBy: string; newEndDate: string }>(
    "POST",
    `/warranties/${encodeURIComponent(input.warrantyId)}/extensions`,
    { phone: input.phone, planId: input.planId, storeOrderNumber: input.storeOrderNumber, idempotencyKey: input.idempotencyKey },
  );
}
