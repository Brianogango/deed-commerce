"use server";

import { requestMeta } from "@/lib/auth/request";
import { checkWarranty, type CoverStatus, daysLeft, normalizeSerial } from "@/lib/erp/warranty-check";
import { allow } from "@/lib/rate-limit";

export interface WarrantyCheckState {
  serial?: string;
  error?: "invalid" | "not_found" | "limited" | "unavailable";
  result?: { status: CoverStatus; product: string; serialMasked?: string; startDate: string; endDate: string; months: number; daysLeft: number };
}

/** Public: any serial, but only the cover and dates come back (see lib/erp/warranty-check.ts). */
export async function checkWarrantyAction(_prev: WarrantyCheckState, form: FormData): Promise<WarrantyCheckState> {
  const typed = String(form.get("serial") ?? "").slice(0, 60);
  const serial = normalizeSerial(typed);
  if (!serial) return { serial: typed, error: "invalid" };
  const ip = (await requestMeta()).ip ?? "unknown";
  // Enough for a shop counter or an office checking its fleet; not for sweeping serial ranges.
  if (!allow(`warranty:${ip}`, [{ ms: 10 * 60_000, max: 30 }, { ms: 24 * 3600_000, max: 300 }]).ok) return { serial: typed, error: "limited" };
  try {
    const w = await checkWarranty(serial);
    if (!w) return { serial: typed, error: "not_found" };
    return { serial: typed, result: { ...w, daysLeft: w.status === "active" ? daysLeft(w.endDate) : 0 } };
  } catch (err) {
    console.error("[warranty-check]", err);
    return { serial: typed, error: "unavailable" };
  }
}
