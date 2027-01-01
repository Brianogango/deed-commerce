"use client";

import { type ReactNode, useActionState } from "react";

import type { LeadFormState } from "@/app/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    thanks: "Thanks, we've got it.",
    touch: " Someone from Deed will be in touch soon.",
    reference: (r: string) => ` Your reference is ${r}.`,
    failed: "We couldn't send your request just now. Nothing was lost: try again, or",
    sendWa: "send it on WhatsApp",
    need: "What do you need?",
    chooseOne: "Choose one",
    organisation: "Organisation",
    company: "Company (optional)",
    name: "Your name",
    phone: "Phone",
    email: "Email (optional)",
    date: "Preferred date (optional)",
    sites: "Number of sites (optional)",
    devicesBiz: "How many devices? (optional)",
    devices: "Number of devices (optional)",
    details: "Details",
    phBiz: "For example: 12 laptops for a new office, Core i5, 16 GB, delivered to Westlands.",
    ph: "For example: 6 cameras for a two-storey office, with remote viewing on phones.",
    sending: "Sending…",
    chat: "Or chat on WhatsApp ›",
    privacy: "We use these details only to answer this request. See our",
    privacyLink: "privacy policy",
    types: {} as Record<string, string>,
  },
  sw: {
    thanks: "Asante, tumeipokea.",
    touch: " Mtu kutoka Deed atawasiliana nawe hivi karibuni.",
    reference: (r: string) => ` Namba yako ya kumbukumbu ni ${r}.`,
    failed: "Hatukuweza kutuma ombi lako sasa hivi. Hakuna kilichopotea: jaribu tena, au",
    sendWa: "litume kwa WhatsApp",
    need: "Unahitaji nini?",
    chooseOne: "Chagua kimoja",
    organisation: "Shirika",
    company: "Kampuni (si lazima)",
    name: "Jina lako",
    phone: "Simu",
    email: "Barua pepe (si lazima)",
    date: "Tarehe unayopendelea (si lazima)",
    sites: "Idadi ya maeneo (si lazima)",
    devicesBiz: "Vifaa vingapi? (si lazima)",
    devices: "Idadi ya vifaa (si lazima)",
    details: "Maelezo",
    phBiz: "Kwa mfano: laptop 12 kwa ofisi mpya, Core i5, 16 GB, zifikishwe Westlands.",
    ph: "Kwa mfano: kamera 6 kwa ofisi ya ghorofa mbili, ukiweza kutazama kwenye simu.",
    sending: "Inatuma…",
    chat: "Au ongea nasi kwa WhatsApp ›",
    privacy: "Tunatumia taarifa hizi kujibu ombi hili tu. Angalia",
    privacyLink: "taarifa yetu ya faragha",
    types: {
      "IT support contract": "Mkataba wa huduma za IT",
      "CCTV installation": "Kufunga CCTV",
      "Network and Wi-Fi setup": "Kuweka mtandao na Wi-Fi",
      "Device setup and deployment": "Kuandaa na kusambaza vifaa",
      "Repairs for an office": "Matengenezo kwa ofisi",
      "IT equipment disposal": "Kuondoa vifaa vya zamani vya IT",
      "Something else": "Kitu kingine",
      "Laptops for a team": "Laptop kwa timu",
      "Desktops and monitors": "Kompyuta za mezani na skrini",
      "Printers and consumables": "Printa na vifaa vyake",
      "Software licences": "Leseni za programu",
      "A business account": "Akaunti ya biashara",
    } as Record<string, string>,
  },
});

interface Props {
  action: (state: LeadFormState, form: FormData) => Promise<LeadFormState>;
  serviceTypes: readonly string[];
  business?: boolean;
  /** The service already chosen, on a page about one service. */
  choice?: string;
  /** An example for the details box that fits the page. */
  placeholder?: string;
  submitLabel: string;
  whatsappHref: string;
  icons: { check: ReactNode; alert: ReactNode };
}

const initial: LeadFormState = { status: "idle", errors: {} };

/** Quote request (§13): 48 px fields, labels above, errors under the field in plain words. */
export function QuoteForm({ action, serviceTypes, business, choice, placeholder, submitLabel, whatsappHref, icons }: Props) {
  const t = T[useLang()];
  const [state, formAction, pending] = useActionState(action, initial);
  const v = state.values ?? {};
  const err = state.errors;

  if (state.status === "sent") {
    return (
      <div className="notice notice-success" role="status">
        {icons.check}
        <span>
          <strong>{t.thanks}</strong>
          {t.touch}
          {state.reference ? t.reference(state.reference) : ""}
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
            {t.failed} <a href={whatsappHref}>{t.sendWa}</a>.
          </span>
        </div>
      ) : null}
      <div className="form-grid">
        {field(
          "serviceType",
          t.need,
          <select {...a11y("serviceType")} defaultValue={v.serviceType ?? choice ?? ""} required>
            <option value="" disabled>
              {t.chooseOne}
            </option>
            {serviceTypes.map((s) => (
              <option key={s} value={s}>
                {t.types[s] ?? s}
              </option>
            ))}
          </select>,
        )}
        {field("company", business ? t.organisation : t.company, <input {...a11y("company")} defaultValue={v.company} autoComplete="organization" />)}
        {field("contactName", t.name, <input {...a11y("contactName")} defaultValue={v.contactName} autoComplete="name" required />)}
        {field("phone", t.phone, <input {...a11y("phone", true)} defaultValue={v.phone} type="tel" inputMode="tel" autoComplete="tel" required />, "07… or +254…")}
        {field("email", t.email, <input {...a11y("email")} defaultValue={v.email} type="email" autoComplete="email" />)}
        {field("preferredDate", t.date, <input {...a11y("preferredDate")} defaultValue={v.preferredDate} type="date" />)}
        {field("sites", t.sites, <input {...a11y("sites")} defaultValue={v.sites} inputMode="numeric" />)}
        {field("devices", business ? t.devicesBiz : t.devices, <input {...a11y("devices")} defaultValue={v.devices} inputMode="numeric" />)}
        {field(
          "details",
          t.details,
          <textarea {...a11y("details")} defaultValue={v.details} required placeholder={placeholder ?? (business ? t.phBiz : t.ph)} />,
        )}
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="visually-hidden" aria-hidden="true" />
      <div className="action-row" style={{ marginTop: 20 }}>
        <button type="submit" className="btn btn-primary btn-lg" disabled={pending} aria-busy={pending}>
          {pending ? t.sending : submitLabel}
        </button>
        <a href={whatsappHref} className="text-link">
          {t.chat}
        </a>
      </div>
      <p className="t-small t-muted" style={{ marginTop: 12 }}>
        {t.privacy} <a href="/privacy">{t.privacyLink}</a>.
      </p>
    </form>
  );
}
