"use server";

import { localize } from "@/lib/i18n/messages";

import { createLead, subscribeEmail } from "@/lib/erp/client";
import type { LeadRequest } from "@/lib/erp/types";
import { type LeadFieldErrors, validateLead } from "@/lib/leads/validate";

export interface LeadFormState {
  status: "idle" | "invalid" | "sent" | "failed";
  errors: LeadFieldErrors;
  reference?: string;
  values?: Record<string, string>;
}

/** Quote requests go to the ERP CRM through POST /leads (§11). Nothing is stored in the store. */
async function submitLeadInner(kind: Exclude<LeadRequest["kind"], "agent_referral">, source: string, _prev: LeadFormState, form: FormData): Promise<LeadFormState> {
  // Bound arguments come from the browser: only the two public forms may post here.
  if (kind !== "it_service" && kind !== "business") return { status: "invalid", errors: {} };
  // Honeypot: real people never fill this hidden field.
  if (typeof form.get("website") === "string" && form.get("website")) {
    return { status: "sent", errors: {} };
  }
  const values = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const { lead, errors } = validateLead(form, kind, source);
  if (!lead) return { status: "invalid", errors, values };
  try {
    const { reference } = await createLead(lead);
    return { status: "sent", errors: {}, reference };
  } catch (err) {
    console.error("[leads] could not send to the ERP", err);
    return { status: "failed", errors: {}, values };
  }
}

export async function submitLead(...args: Parameters<typeof submitLeadInner>) {
  return localize(await submitLeadInner(...args));
}

export interface SubscribeState {
  status: "idle" | "invalid" | "sent" | "failed";
  email?: string;
}

/** Footer email sign-up (A1.1): one address, sent to the ERP's list. */
export async function subscribe(_prev: SubscribeState, form: FormData): Promise<SubscribeState> {
  if (typeof form.get("website") === "string" && form.get("website")) return { status: "sent" };
  const raw = form.get("email");
  const email = typeof raw === "string" ? raw.trim().slice(0, 200) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: "invalid", email };
  const lang = form.get("lang") === "sw" ? "sw" : "en";
  try {
    await subscribeEmail({ email: email.toLowerCase(), lang, source: "footer" });
    return { status: "sent" };
  } catch (err) {
    console.error("[subscribe] could not send to the ERP", err);
    return { status: "failed", email };
  }
}
