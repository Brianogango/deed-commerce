import "server-only";

import { erpCall, plainText } from "./call";
import { isMockMode } from "./client";
import { listRepairs, parseRepair, type Repair } from "./repairs";
import { db } from "../db";

/**
 * What the customer bought in Deed's shops, next to what they bought online
 * (A3.2, A3.4). deed-erp: app/api/public/v1/commerce/customers/lookup and
 * customers/{contactId}/orders, /devices, /repairs.
 *
 * Only an account whose number has passed the recycled-number check (a
 * full-access session) is ever linked to its ERP contact or shown shop
 * history: someone who has just been given an old number must never see the
 * previous owner's purchases.
 */

export interface ShopPurchase {
  number: string;
  date: string;
  total: number;
  balance: number;
  status: "paid" | "part_paid" | "open";
  items: Array<{ description: string; qty: number; serialMasked?: string }>;
}

export interface ShopDevice {
  serialRef: string;
  serialMasked?: string;
  model: string;
  warranty: { status: "active" | "expired" | "manufacturer"; daysLeft?: number };
}

const masked = (v: unknown) => (typeof v === "string" && v.includes("•") ? v.slice(0, 40) : undefined);
const money = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : 0);

export function parseShopPurchase(x: Record<string, unknown>): ShopPurchase | null {
  const number = plainText(x.number, 40);
  const date = plainText(x.date, 10);
  if (!number || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const status = x.status === "paid" || x.status === "part_paid" ? x.status : "open";
  const items = (Array.isArray(x.items) ? x.items : []).slice(0, 50).flatMap((l) => {
    const r = (l ?? {}) as Record<string, unknown>;
    const description = plainText(r.description, 200);
    if (!description) return [];
    const serialMasked = masked(r.serialMasked);
    return [{ description, qty: Math.max(1, Math.round(Number(r.qty) || 1)), ...(serialMasked ? { serialMasked } : {}) }];
  });
  return { number, date, total: money(x.total), balance: Math.max(0, money(x.balance)), status, items };
}

export function parseShopDevice(x: Record<string, unknown>): ShopDevice | null {
  const serialRef = plainText(x.serialRef, 80);
  const model = plainText(x.model, 120);
  if (!serialRef || !model) return null;
  const w = (x.warranty ?? {}) as Record<string, unknown>;
  const status = w.status === "active" || w.status === "manufacturer" ? w.status : "expired";
  const daysLeft = Number(w.daysLeft);
  return { serialRef, serialMasked: masked(x.serialMasked), model, warranty: status === "active" && Number.isFinite(daysLeft) ? { status, daysLeft: Math.max(0, Math.round(daysLeft)) } : { status } };
}

const list = <T>(r: unknown, parse: (x: Record<string, unknown>) => T | null): T[] =>
  (Array.isArray(r) ? r : []).map((x) => parse((x ?? {}) as Record<string, unknown>)).filter((x): x is T => x !== null);

/**
 * The customer's ERP contact id: the one kept on the account, else looked up
 * by phone (never created) and kept. null when the ERP has none yet or the
 * session hasn't proven the number is theirs.
 */
export async function erpContactFor(customer: { id: string; phone: string; erpContactId: string | null }, fullAccess: boolean): Promise<string | null> {
  if (!fullAccess) return null;
  if (customer.erpContactId) return customer.erpContactId;
  const r = isMockMode()
    ? { contactId: `ct_mock_${customer.phone.replace(/\D/g, "").slice(-9)}` }
    : await erpCall<{ contactId?: unknown } | null>("GET", `/customers/lookup?phone=${encodeURIComponent(customer.phone)}`);
  const contactId = plainText(r?.contactId, 80);
  if (!contactId) return null;
  // Another account already holds this contact (a number that moved): leave both as they are.
  await db.customer.updateMany({ where: { id: customer.id, erpContactId: null }, data: { erpContactId: contactId } }).catch(() => undefined);
  const now = await db.customer.findUnique({ where: { id: customer.id }, select: { erpContactId: true } });
  return now?.erpContactId === contactId ? contactId : null;
}

const path = (contactId: string, what: string) => `/customers/${encodeURIComponent(contactId)}/${what}`;

/** Shop purchases (online orders are left out by the ERP; the store has those). */
export async function shopPurchases(contactId: string): Promise<ShopPurchase[]> {
  if (isMockMode()) return mockPurchases();
  return list(await erpCall<unknown>("GET", path(contactId, "orders")), parseShopPurchase);
}

/** Devices on the contact's e-warranties, serials masked. */
export async function shopDevices(contactId: string): Promise<ShopDevice[]> {
  if (isMockMode()) return [{ serialRef: "w_mock_1", serialMasked: "••••7K2Q", model: "HP EliteBook 840 G6", warranty: { status: "active", daysLeft: 41 } }];
  return list(await erpCall<unknown>("GET", path(contactId, "devices")), parseShopDevice);
}

/** Repairs by contact once the account is linked, else by phone as before. */
export async function repairsFor(customer: { phone: string }, contactId: string | null): Promise<Repair[]> {
  if (!contactId || isMockMode()) return listRepairs(customer.phone);
  return list(await erpCall<unknown>("GET", path(contactId, "repairs")), parseRepair);
}

function mockPurchases(): ShopPurchase[] {
  return [
    {
      number: "INV/2026/0412",
      date: "2026-10-18",
      total: 46_500,
      balance: 0,
      status: "paid",
      items: [
        { description: "HP EliteBook 840 G6 · Core i5 · 16GB · 256GB SSD", qty: 1, serialMasked: "••••7K2Q" },
        { description: "Laptop bag", qty: 1 },
      ],
    },
  ];
}

/** The account's repairs: by ERP contact when linked, else by phone. Only for a full-access session (§9). */
export async function myRepairs(customer: { id: string; phone: string; erpContactId: string | null }, fullAccess: boolean): Promise<Repair[]> {
  if (!fullAccess) return [];
  const contactId = await erpContactFor(customer, fullAccess).catch(() => null);
  return repairsFor(customer, contactId);
}
