"use server";

import { localize } from "@/lib/i18n/messages";

import { createLead } from "@/lib/erp/client";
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
