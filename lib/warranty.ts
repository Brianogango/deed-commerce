/**
 * Warranty status (§8, A3.5). Cover starts when the customer has the goods
 * (collected or delivered) and is tied to the serial and the receipt, not to a
 * phone number.
 */

export type WarrantyStatus = "active" | "pending" | "expired" | "none";

export interface WarrantyView {
  status: WarrantyStatus;
  endsAt?: Date;
  daysLeft?: number;
  cover: string;
}

export function addMonths(d: Date, months: number): Date {
  const r = new Date(d);
  const day = r.getDate();
  r.setMonth(r.getMonth() + months);
  // 31 Jan + 1 month → last day of Feb, not 3 Mar.
  if (r.getDate() < day) r.setDate(0);
  return r;
}

export function coverLabel(provider: string, months: number, sellingMode: string): string {
  if (months <= 0) return "No warranty";
  if (provider === "deed") return `Deed${sellingMode === "DEED_RENEWED" ? " renewed" : ""} · ${months} month${months === 1 ? "" : "s"}`;
  if (provider === "manufacturer") return `Manufacturer · ${months} month${months === 1 ? "" : "s"}`;
  return `Partner · ${months} month${months === 1 ? "" : "s"}`;
}

export function warrantyFor(item: { warrantyMonths: number; warrantyProvider: string; sellingMode: string }, handedOverAt: Date | null, now: Date = new Date()): WarrantyView {
  const cover = coverLabel(item.warrantyProvider, item.warrantyMonths, item.sellingMode);
  if (item.warrantyMonths <= 0) return { status: "none", cover };
  if (!handedOverAt) return { status: "pending", cover };
  const endsAt = addMonths(handedOverAt, item.warrantyMonths);
  const daysLeft = Math.ceil((endsAt.getTime() - now.getTime()) / 86_400_000);
  return { status: daysLeft > 0 ? "active" : "expired", endsAt, daysLeft: Math.max(0, daysLeft), cover };
}
