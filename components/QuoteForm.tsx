"use client";

import { type ReactNode, useActionState } from "react";

import type { LeadFormState } from "@/app/actions";

interface Props {
  action: (state: LeadFormState, form: FormData) => Promise<LeadFormState>;
  serviceTypes: readonly string[];
  business?: boolean;
  submitLabel: string;
  whatsappHref: string;
  icons: { check: ReactNode; alert: ReactNode };
}

const initial: LeadFormState = { status: "idle", errors: {} };

/** Quote request (§13): 48 px fields, labels above, errors under the field in plain words. */
export function QuoteForm({ action, serviceTypes, business, submitLabel, whatsappHref, icons }: Props) {
  const [state, formAction, pending] = useActionState(action, initial);
  const v = state.values ?? {};
  const err = state.errors;

  if (state.status === "sent") {
    return (
      <div className="notice notice-success" role="status">
        {icons.check}
        <span>
          <strong>Thanks, we&apos;ve got it.</strong> Someone from Deed will be in touch soon.
          {state.reference ? ` Your reference is ${state.reference}.` : ""}
        </span>
      </div>
    );
  }

  const field = (name: keyof typeof err, label: string, input: ReactNode, hint?: string) => (
    <div className={`field${name === "details" ? " full" : ""}`}>
      <label htmlFor={`f-${name}`}>{label}</label>
      {hint ? (
        <span className="hint" id={`f-${name}-hint`}>
          {hint}
        </span>
      ) : null}
      {input}
      {err[name] ? (
        <span className="error" id={`f-${name}-error`}>
          {err[name]}
        </span>
      ) : null}
    </div>
  );
  const a11y = (name: keyof typeof err, hint = false) => ({
    id: `f-${name}`,
    name,
    "aria-invalid": err[name] ? true : undefined,
    "aria-describedby": [hint ? `f-${name}-hint` : "", err[name] ? `f-${name}-error` : ""].filter(Boolean).join(" ") || undefined,
  });

  return (
    <form action={formAction} className="quote-form" noValidate>
      {state.status === "failed" ? (
        <div className="notice notice-error" role="alert" style={{ marginBottom: 16 }}>
          {icons.alert}
          <span>
            We couldn&apos;t send your request just now. Nothing was lost: try again, or <a href={whatsappHref}>send it on WhatsApp</a>.
          </span>
        </div>
      ) : null}
      <div className="form-grid">
        {field(
          "serviceType",
          "What do you need?",
          <select {...a11y("serviceType")} defaultValue={v.serviceType ?? ""} required>
            <option value="" disabled>
              Choose one
            </option>
            {serviceTypes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>,
        )}
        {field("company", business ? "Organisation" : "Company (optional)", <input {...a11y("company")} defaultValue={v.company} autoComplete="organization" />)}
        {field("contactName", "Your name", <input {...a11y("contactName")} defaultValue={v.contactName} autoComplete="name" required />)}
        {field("phone", "Phone", <input {...a11y("phone", true)} defaultValue={v.phone} type="tel" inputMode="tel" autoComplete="tel" required />, "07… or +254…")}
        {field("email", "Email (optional)", <input {...a11y("email")} defaultValue={v.email} type="email" autoComplete="email" />)}
        {field("preferredDate", "Preferred date (optional)", <input {...a11y("preferredDate")} defaultValue={v.preferredDate} type="date" />)}
        {field("sites", "Number of sites (optional)", <input {...a11y("sites")} defaultValue={v.sites} inputMode="numeric" />)}
        {field("devices", business ? "How many devices? (optional)" : "Number of devices (optional)", <input {...a11y("devices")} defaultValue={v.devices} inputMode="numeric" />)}
        {field(
          "details",
          "Details",
          <textarea {...a11y("details")} defaultValue={v.details} required placeholder={business ? "For example: 12 laptops for a new office, Core i5, 16 GB, delivered to Westlands." : "For example: 6 cameras for a two-storey office, with remote viewing on phones."} />,
        )}
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="visually-hidden" aria-hidden="true" />
      <div className="action-row" style={{ marginTop: 20 }}>
        <button type="submit" className="btn btn-primary btn-lg" disabled={pending} aria-busy={pending}>
          {pending ? "Sending…" : submitLabel}
        </button>
        <a href={whatsappHref} className="text-link">
          Or chat on WhatsApp ›
        </a>
      </div>
      <p className="t-small t-muted" style={{ marginTop: 12 }}>
        We use these details only to answer this request. See our <a href="/privacy">privacy notice</a>.
      </p>
    </form>
  );
}
