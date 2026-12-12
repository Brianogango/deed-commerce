"use server";

import { getAgentForCustomer, handOver, scanParcel } from "@/lib/agents";
import { getSession, hasPhone } from "@/lib/auth/session";

async function currentAgent() {
  const s = await getSession();
  if (!s || !hasPhone(s.customer)) return null;
  const agent = await getAgentForCustomer(s.customer);
  return agent ? { agent, phone: s.customer.phone } : null;
}

export interface ScanState {
  ok?: boolean;
  message?: string;
}

export async function scanAction(_prev: ScanState, form: FormData): Promise<ScanState> {
  const a = await currentAgent();
  if (!a) return { ok: false, message: "Sign in with your agent number." };
  const r = await scanParcel(a.agent, String(form.get("code") ?? ""));
  return r.ok ? { ok: true, message: `${r.orderNumber} received · ${r.customer} told by SMS` } : { ok: false, message: r.message };
}

export interface HandoverState {
  status: "idle" | "released" | "wrong" | "locked" | "blocked";
  message?: string;
  triesLeft?: number;
  until?: string;
}

export async function handoverAction(_prev: HandoverState, form: FormData): Promise<HandoverState> {
  const a = await currentAgent();
  if (!a) return { status: "blocked", message: "Sign in with your agent number." };
  const r = await handOver(a.agent, a.phone, String(form.get("order") ?? ""), String(form.get("code") ?? "").replace(/\D/g, ""));
  if (r.ok) return { status: "released" };
  if (r.reason === "wrong") return { status: "wrong", triesLeft: r.triesLeft };
  if (r.reason === "locked") return { status: "locked", until: r.until.toISOString() };
  return { status: "blocked", message: r.message };
}
