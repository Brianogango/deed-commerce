/**
 * Return rules from §8 (decided launch policy; a lawyer checks it against the
 * Consumer Protection Act before launch). Pure functions, so they are tested
 * directly and shared by the form and the server.
 */

export type ReturnReason = "damaged" | "defective" | "unwanted";
export type Resolution = "refund" | "replace";

export const RETURN_WINDOW_DAYS = 7;
/** §6: refunds up to KES 10,000 are approved when the return is accepted; larger ones need Finance. */
export const AUTO_APPROVE_LIMIT = 10_000;

export const REASONS: Record<ReturnReason, { label: string; hint: string; condition: "damaged" | "defective" | "good" }> = {
  damaged: { label: "Damaged", hint: "Arrived broken", condition: "damaged" },
  defective: { label: "Defective", hint: "Doesn't work", condition: "defective" },
  unwanted: { label: "Unwanted", hint: "Unused, sealed", condition: "good" },
};

export const REASONS_SW: Record<ReturnReason, { label: string; hint: string }> = {
  damaged: { label: "Imeharibika", hint: "Ilifika imevunjika" },
  defective: { label: "Ina hitilafu", hint: "Haifanyi kazi" },
  unwanted: { label: "Siihitaji", hint: "Haijatumika, imefungwa" },
};

export interface ReturnableItem {
  sellingMode: string;
  isSoftware: boolean;
}

export interface Eligibility {
  eligible: boolean;
  reasons: ReturnReason[];
  /** Why it can't be returned, in plain words. */
  why?: string;
  until?: Date;
  /** Past the window but under warranty: route to a warranty claim. */
  warrantyRoute?: boolean;
}

export function returnEligibility(item: ReturnableItem, handedOverAt: Date | null, now: Date = new Date()): Eligibility {
  if (!handedOverAt) return { eligible: false, reasons: [], why: "You can ask for a return once you have it." };
  const until = new Date(handedOverAt.getTime() + RETURN_WINDOW_DAYS * 86_400_000);
  if (now > until) {
    return { eligible: false, reasons: [], until, warrantyRoute: true, why: "The 7-day return window has passed. Faults are covered by the warranty instead." };
  }
  if (item.isSoftware) return { eligible: true, reasons: ["unwanted"], until, why: "Licences can be returned only unused and unactivated." };
  switch (item.sellingMode) {
    case "DEED_RENEWED":
      // 7 days, any reason, returned as received with accessories.
      return { eligible: true, reasons: ["damaged", "defective", "unwanted"], until };
    case "NEW_STOCKED":
      // Sealed: any reason. Opened: faulty or not as described only (dead on arrival → swap).
      return { eligible: true, reasons: ["damaged", "defective", "unwanted"], until };
    default:
      // Vendor-sourced: the vendor's terms; minimum faulty or not as described.
      return { eligible: true, reasons: ["damaged", "defective"], until };
  }
}

/** What the customer may ask for. New items that arrived faulty are swapped from stock first (§8). */
export function resolutionsFor(item: ReturnableItem, reason: ReturnReason): Resolution[] {
  if (item.sellingMode === "NEW_STOCKED" && reason !== "unwanted") return ["replace", "refund"];
  return ["refund", "replace"];
}

export function needsFinanceApproval(refundAmount: number): boolean {
  return refundAmount > AUTO_APPROVE_LIMIT;
}
