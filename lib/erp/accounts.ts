import "server-only";

import { erpCall, erpCallOrRefusal, plainText } from "./call";
import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";
import type { ErpAgent } from "./agents";

/**
 * Store accounts and the ERP (deed-erp: app/api/public/v1/commerce/agents/[id],
 * customers/phone-change). The ERP finds repairs, tickets and agents by phone,
 * so a number changed on the store is changed there too.
 */

/** GET /agents/{id}: the agent by their ERP id, with the number the ERP has for them. null when unknown. */
export async function erpAgentById(agentId: string): Promise<(ErpAgent & { phone: string | null }) | null> {
  const r = await erpCall<Record<string, unknown> | null>("GET", `/agents/${encodeURIComponent(agentId)}`);
  if (!r) return null;
  const id = plainText(r.agentId, 80);
  if (!id) throw new ErpCommerceError("Unexpected reply from GET /agents/{id}");
  const name = plainText(r.name, 120) ?? "Agent";
  return {
    agentId: id,
    name,
    firstName: plainText(r.firstName, 60) ?? name.split(" ")[0]!,
    pointId: plainText(r.pointId, 80) ?? null,
    pointName: plainText(r.pointName, 120) ?? null,
    pointAddress: plainText(r.pointAddress, 200) ?? null,
    approved: r.approved === true,
    joinedAt: typeof r.joinedAt === "string" && !Number.isNaN(Date.parse(r.joinedAt)) ? r.joinedAt : new Date().toISOString(),
    phone: plainText(r.phone, 20) ?? null,
  };
}

export interface PhoneChangeSync {
  oldPhone: string;
  newPhone: string;
  /** Set for Deed Xpress agents: the ERP moves the agent's number and holds payouts for 48 hours. */
  agentId?: string | null;
  by: "self" | "staff";
  staffName?: string | null;
}

/**
 * POST /customers/phone-change: the ERP moves its contacts (and the agent) from the old
 * number to the new one. Returns false when the ERP couldn't be reached; the change on
 * the store still stands and is sent again later.
 */
/**
 * POST /customers: a store account for the ERP's Contacts. The ERP matches by the contact it gave
 * before, then phone, then email, or adds the customer; only empty fields are filled. Returns the
 * contact id, or null when the ERP couldn't be reached or refused (it is sent again later).
 */
export async function erpUpsertCustomer(c: { name: string; phone: string | null; email: string | null; clientId: string | null }, reason?: (value: string) => void): Promise<string | null> {
  if (isMockMode()) return null;
  try {
    const r = await erpCallOrRefusal<{ clientId?: unknown }>("POST", "/customers", { name: c.name, ...(c.phone ? { phone: c.phone } : {}), ...(c.email ? { email: c.email } : {}), ...(c.clientId ? { clientId: c.clientId } : {}) });
    if (!r.ok) {
      reason?.("refused-" + r.status);
      return null;
    }
    const id = r.data?.clientId;
    if (typeof id === "string" && id.trim() && id.length <= 80) return id;
    reason?.("invalid-response");
    return null;
  } catch (error) {
    const status = (error as { status?: number })?.status;
    reason?.(typeof status === "number" ? "http-" + status : "unavailable");
    return null;
  }
}

export async function erpPhoneChange(change: PhoneChangeSync): Promise<boolean> {
  if (isMockMode()) return true;
  try {
    const r = await erpCallOrRefusal<Record<string, unknown>>("POST", "/customers/phone-change", change);
    if (!r.ok) console.warn(`[accounts] ERP refused the phone change: ${r.error ?? r.status}`);
    return r.ok;
  } catch (e) {
    console.warn(`[accounts] ERP phone change not sent: ${(e as Error).message}`);
    return false;
  }
}

// ---------------------------------------------------------------- in-store purchases

export interface InStoreOrder {
  id: string;
  number: string;
  /** YYYY-MM-DD */
  date: string;
  status: "paid" | "part_paid" | "unpaid";
  total: number;
  lines: { name: string; qty: number; serialEnd: string | null }[];
}

/** One in-store purchase from GET /customers/{id}/orders; null when it can't be read. */
export function parseInStoreOrder(x: unknown): InStoreOrder | null {
  const o = (x ?? {}) as Record<string, unknown>;
  const id = plainText(o.id, 80);
  const number = plainText(o.number, 40);
  const date = typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : undefined;
  const total = Number(o.total);
  if (!id || !number || !date || !Number.isFinite(total)) return null;
  const status = o.status === "paid" || o.status === "part_paid" ? o.status : "unpaid";
  const lines = (Array.isArray(o.lines) ? o.lines : [])
    .map((l) => {
      const r = (l ?? {}) as Record<string, unknown>;
      const name = plainText(r.name, 160);
      return name ? { name, qty: Math.max(1, Math.round(Number(r.qty) || 1)), serialEnd: plainText(r.serialEnd, 8) ?? null } : null;
    })
    .filter((l): l is InStoreOrder["lines"][number] => Boolean(l));
  return { id, number, date, status, total, lines };
}

/**
 * GET /customers/{clientId}/orders: what the customer bought in a Deed shop (A3.2).
 * Empty when the ERP has none or can't be reached: the account then shows its online orders only.
 * null when the ERP says the id is no person's contact (unknown, or a company's record that an
 * older sign-up was linked to by mistake): the caller links the account again.
 */
export async function erpInStoreOrders(clientId: string): Promise<InStoreOrder[] | null> {
  if (isMockMode()) return [];
  try {
    const r = await erpCall<{ items?: unknown } | null>("GET", `/customers/${encodeURIComponent(clientId)}/orders`);
    if (r === null) return null;
    return (Array.isArray(r?.items) ? r.items : []).map(parseInStoreOrder).filter((o): o is InStoreOrder => Boolean(o));
  } catch (e) {
    console.warn(`[accounts] in-store orders not read: ${(e as Error).message}`);
    return [];
  }
}

// ---------------------------------------------------------------- email unsubscribe

/**
 * POST /subscribers/unsubscribe: by the token in an email's link, or by an address typed
 * on the unsubscribe page. True when done or when the ERP had no such sign-up (the page
 * says the same either way, so it can't be used to check who is on the list).
 */
export async function erpUnsubscribe(by: { token: string } | { email: string }): Promise<boolean> {
  if (isMockMode()) return true;
  try {
    const r = await erpCallOrRefusal<unknown>("POST", "/subscribers/unsubscribe", by);
    return r.ok || r.status === 404;
  } catch (e) {
    console.warn(`[accounts] unsubscribe not sent: ${(e as Error).message}`);
    return false;
  }
}
