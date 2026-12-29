"use client";

import { useActionState } from "react";

import { addLeadAction, type LeadFormState } from "@/app/[lang]/xpress/app/agent-actions";

const KINDS = [
  ["repair", "Repair"],
  ["business", "Business order"],
  ["trade_in", "Trade-in"],
  ["other", "Something else"],
] as const;

/** New lead (A5.6). The customer agrees to be contacted before their number goes to Deed. */
export function LeadForm() {
  const [s, action, pending] = useActionState<LeadFormState, FormData>(addLeadAction, {});
  const v = s.values ?? {};
  return (
    <form action={action} className="stack-3">
      <h1 className="t-h2">New lead</h1>
      <fieldset className="segmented" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>What do they need?</legend>
        <div className="segments" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          {KINDS.map(([k, label]) => (
            <label key={k} className="segment">
              <input type="radio" name="kind" value={k} defaultChecked={(v.kind ?? "repair") === k} />
              <span className="segment-label">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="title">In a few words</label>
        <input id="title" name="title" defaultValue={v.title} placeholder="e.g. Office printers ×3" maxLength={80} />
      </div>
      <div className="field">
        <label htmlFor="detail">Details (optional)</label>
        <textarea id="detail" name="detail" defaultValue={v.detail} placeholder="e.g. Kasarani school, wants a quote this week" maxLength={500} />
      </div>
      <div className="field">
        <label htmlFor="customerName">Customer&apos;s name</label>
        <input id="customerName" name="customerName" defaultValue={v.customerName} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor="customerPhone">Customer&apos;s phone</label>
        <input id="customerPhone" name="customerPhone" type="tel" inputMode="tel" defaultValue={v.customerPhone} autoComplete="off" />
      </div>
      <label className="check-row">
        <input type="checkbox" name="consent" /> The customer agreed that Deed may call them about this.
      </label>
      {s.error ? (
        <p className="notice notice-error" role="alert">
          {s.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending} aria-busy={pending}>
        {pending ? "Sending…" : "Send to Deed sales"}
      </button>
    </form>
  );
}
