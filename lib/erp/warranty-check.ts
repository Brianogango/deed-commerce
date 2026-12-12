import "server-only";

import { erpCall, plainText } from "./call";
import { isMockMode } from "./client";

/**
 * The public warranty check (A3.5): a serial number in, the cover out. Only
 * the cover status, the product and the dates: never the buyer's name, phone,
 * invoice or certificate, which stay behind the buyer's verified number
 * (/account/warranty).
 *
 * ERP endpoint: GET /warranties/check?serial= → { found: false } | { found: true, status, productName, serialMasked, startDate, endDate, months }
 */

export type CoverStatus = "active" | "expired" | "void";

export interface WarrantyCheck {
  status: CoverStatus;
  product: string;
  serialMasked?: string;
  startDate: string;
  endDate: string;
  months: number;
}

/** "5cg 123-4abc" → "5CG123-4ABC"; null when it can't be a serial number. */
export function normalizeSerial(raw: unknown): string | null {
  const s = String(raw ?? "").replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9][A-Z0-9\-/.]{3,39}$/.test(s) ? s : null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whitelist the ERP's reply: anything else it sends is dropped. */
export function parseWarrantyCheck(x: unknown): WarrantyCheck | null {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  if (o.found !== true || !["active", "expired", "void"].includes(String(o.status))) return null;
  const startDate = String(o.startDate ?? "").slice(0, 10);
  const endDate = String(o.endDate ?? "").slice(0, 10);
  if (!DAY.test(startDate) || !DAY.test(endDate)) return null;
  return {
    status: o.status as CoverStatus,
    product: plainText(o.productName, 120) ?? "Device",
    // Only masked serials ever reach a page (§10).
    serialMasked: typeof o.serialMasked === "string" && o.serialMasked.includes("•") ? o.serialMasked.slice(0, 20) : undefined,
    startDate,
    endDate,
    months: Math.max(0, Math.round(Number(o.months) || 0)),
  };
}

/** Days of cover left (0 once ended); cover runs to the end of the end date, Nairobi time. */
export function daysLeft(endDate: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(`${endDate}T23:59:59+03:00`).getTime() - now) / 86_400_000));
}

export async function checkWarranty(serial: string): Promise<WarrantyCheck | null> {
  if (!isMockMode()) return parseWarrantyCheck(await erpCall<unknown>("GET", `/warranties/check?serial=${encodeURIComponent(serial)}`));
  const sample = MOCK_SERIALS[serial];
  return sample ? parseWarrantyCheck({ found: true, ...sample(new Date()) }) : null;
}

// ---------------------------------------------------------------- sample ERP (test sites)

const iso = (d: Date) => d.toISOString().slice(0, 10);
const monthsAgo = (now: Date, m: number) => new Date(now.getFullYear(), now.getMonth() - m, now.getDate() + 1);
const plus = (d: Date, m: number) => new Date(d.getFullYear(), d.getMonth() + m, d.getDate() - 1);

/** Test-site serials, shown on the page so testers can try each answer. */
export const MOCK_SERIALS: Record<string, (now: Date) => Record<string, unknown>> = {
  "5CG8301KXY": (now) => {
    const s = monthsAgo(now, 4);
    return { status: "active", productName: "HP EliteBook 840 G5", serialMasked: "••••1KXY", startDate: iso(s), endDate: iso(plus(s, 12)), months: 12 };
  },
  PF1K22XA: (now) => {
    const s = monthsAgo(now, 15);
    return { status: "expired", productName: "Lenovo ThinkPad T480", serialMasked: "••••22XA", startDate: iso(s), endDate: iso(plus(s, 12)), months: 12 };
  },
  C02ZX1Y2LVDL: (now) => {
    const s = monthsAgo(now, 2);
    return { status: "void", productName: "Apple MacBook Air 13 (2020)", serialMasked: "••••LVDL", startDate: iso(s), endDate: iso(plus(s, 6)), months: 6 };
  },
};
