import "server-only";

import { cookies } from "next/headers";

import type { CartLine } from "@/lib/cart";
import { checkPromoCode } from "@/lib/erp/commerce";
import type { HoldLineRequest, PromoCheck } from "@/lib/erp/commerce-types";

/**
 * Promo codes (A2.2). The ERP owns them: E-commerce › Catalogue › Promotions sets each code's
 * discount, dates, minimum spend and limits. The store only remembers which code the customer
 * applied (a cookie), asks the ERP what it takes off, and sends it with the hold, where the
 * ERP checks it again with the paying phone number and takes it off the held prices.
 */

export const PROMO_COOKIE = "deed_promo";

/** What a customer may type: letters, digits and dashes, stored upper case. */
export function normalisePromo(raw: string): string | null {
  const code = raw.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-Z0-9-]{3,40}$/.test(code) ? code : null;
}

export async function appliedPromo(): Promise<string | null> {
  const v = (await cookies()).get(PROMO_COOKIE)?.value;
  return v ? normalisePromo(v) : null;
}

export async function rememberPromo(code: string): Promise<void> {
  (await cookies()).set(PROMO_COOKIE, code, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86_400 });
}

export async function forgetPromo(): Promise<void> {
  (await cookies()).delete(PROMO_COOKIE);
}

/** The cart's lines as the ERP holds them: used for the hold and for checking a code, so both price the same lines. */
export function holdLinesOf(lines: CartLine[]): HoldLineRequest[] {
  return lines.map((l) => ({
    productId: l.product.id,
    unitId: l.product.unit?.unitId,
    quantity: l.quantity,
    upgradeOptionIds: l.upgradeOptionIds,
    // Deed Care+ goes to the ERP as careId; it comes back as its own hold line ("…#care").
    ...(l.care && l.product.unit ? { careId: l.care.id } : {}),
  }));
}

/**
 * What the applied code takes off this cart now. Before the customer gives a phone (a guest),
 * the check uses a placeholder number; the hold checks again with the real one, which is where
 * "already used" is caught.
 */
export async function priceWithPromo(code: string, lines: CartLine[], phone: string | null, customerRef: string): Promise<PromoCheck> {
  return checkPromoCode({ code, customerPhone: phone ?? "254700000000", customerRef, method: "mpesa", lines: holdLinesOf(lines), promoCode: code });
}
