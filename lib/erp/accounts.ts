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
