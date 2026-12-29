"use client";

import { type ReactNode, useActionState } from "react";

import type { TrackState } from "@/app/[lang]/repairs/track/actions";
import { useLang } from "@/components/LangProvider";
import type { RepairState } from "@/lib/erp/repairs";
import { formatDate, formatDateTime, KES_NUMBER } from "@/lib/format";
import { texts } from "@/lib/i18n/texts";
import { REPAIR_ENDS, trackSteps } from "@/lib/repair-steps";


const T = texts({
  en: {
    number: "Job number",
    numberHint: "On your repair receipt and in our SMS, for example REP-2026-00042.",
    phone: "Phone number you gave us",
    track: "Track repair",
    tracking: "Checking…",
    errors: {
      number: "Enter the job number from your receipt.",
      phone: "Enter a Kenyan mobile number, for example 0712 345 678.",
      not_found: "We can't find a repair with that job number and phone number. Check both against your receipt, or send us the job number on WhatsApp.",
      limited: "Too many tries in a short time. Try again in 15 minutes, or send us the job number on WhatsApp.",
      unavailable: "We can't reach the workshop's records right now. Try again shortly.",
    },
    status: { booked: "Booked in", diagnosing: "Being diagnosed", quote_ready: "Quote ready for you", approved: "Approved", in_repair: "Being repaired", ready: "Ready to collect", collected: "Collected", declined: "Not repaired", cancelled: "Cancelled" } as Record<RepairState, string>,
    hint: {
      booked: "We have your device and its accessories are logged.",
      diagnosing: "A technician is finding the fault. You get a report with photos.",
      quote_ready: "Work starts only after you approve the written quote.",
      approved: "Waiting for a technician or parts.",
      in_repair: "Being fixed, then quality-checked before you collect.",
      ready: "It passed its checks and is waiting for you.",
      collected: "Handed back. Repairs carry a 3-month repair warranty.",
      declined: "The quote was declined, or the fault can't be fixed. Collect your device.",
      cancelled: "This repair was cancelled.",
    } as Record<RepairState, string>,
    repairOf: (n: string) => `Repair ${n}`,
    warrantyJob: "Warranty repair",
    quote: (kes: string) => `Quote: KES ${kes}, VAT included`,
    approve: "Review and approve the quote ↗",
    approveNote: "Sign in with the phone number on the repair, then approve it, and pay if needed, on Deed's repair page.",
    expected: (d: string) => `Expected ready by ${d}`,
    reported: "Reported fault",
    progress: "Progress",
    now: "Now",
    help: "Questions about this repair?",
    whatsapp: "WhatsApp us with the job number",
  },
  sw: {
    number: "Namba ya kazi",
    numberHint: "Kwenye risiti yako ya matengenezo na kwenye SMS yetu, kwa mfano REP-2026-00042.",
    phone: "Namba ya simu uliyotupa",
    track: "Fuatilia matengenezo",
    tracking: "Inaangalia…",
    errors: {
      number: "Andika namba ya kazi kutoka kwenye risiti yako.",
      phone: "Andika namba ya simu ya Kenya, kwa mfano 0712 345 678.",
      not_found: "Hatupati matengenezo yenye namba hiyo ya kazi na namba hiyo ya simu. Linganisha zote mbili na risiti yako, au ututumie namba ya kazi kwa WhatsApp.",
      limited: "Umejaribu mara nyingi kwa muda mfupi. Jaribu tena baada ya dakika 15, au ututumie namba ya kazi kwa WhatsApp.",
      unavailable: "Hatuwezi kufikia kumbukumbu za karakana kwa sasa. Jaribu tena baada ya muda mfupi.",
    },
    status: { booked: "Imepokelewa", diagnosing: "Inachunguzwa", quote_ready: "Bei iko tayari kwako", approved: "Imeidhinishwa", in_repair: "Inatengenezwa", ready: "Iko tayari kuchukuliwa", collected: "Imechukuliwa", declined: "Haikutengenezwa", cancelled: "Imesitishwa" } as Record<RepairState, string>,
    hint: {
      booked: "Tuna kifaa chako na vifaa vyake vimeandikwa.",
      diagnosing: "Fundi anatafuta hitilafu. Utapata ripoti yenye picha.",
      quote_ready: "Kazi inaanza tu ukiidhinisha bei ya maandishi.",
      approved: "Inasubiri fundi au vipuri.",
      in_repair: "Inatengenezwa, kisha inakaguliwa kabla hujaichukua.",
      ready: "Imepita ukaguzi na inakusubiri.",
      collected: "Imerudishwa. Matengenezo yana dhamana ya miezi 3.",
      declined: "Bei ilikataliwa, au hitilafu haiwezi kutengenezwa. Chukua kifaa chako.",
      cancelled: "Matengenezo haya yalisitishwa.",
    } as Record<RepairState, string>,
    repairOf: (n: string) => `Matengenezo ${n}`,
    warrantyJob: "Matengenezo ya dhamana",
    quote: (kes: string) => `Bei: KES ${kes}, pamoja na VAT`,
    approve: "Kagua na uidhinishe bei ↗",
    approveNote: "Ingia kwa namba ya simu iliyo kwenye matengenezo, kisha uidhinishe, na ulipe ikihitajika, kwenye ukurasa wa matengenezo wa Deed.",
    expected: (d: string) => `Inatarajiwa kuwa tayari ${d}`,
    reported: "Hitilafu iliyoripotiwa",
    progress: "Maendeleo",
    now: "Sasa",
    help: "Maswali kuhusu matengenezo haya?",
    whatsapp: "Tuandikie WhatsApp na namba ya kazi",
  },
});

interface Props {
  action: (state: TrackState, form: FormData) => Promise<TrackState>;
  /** The signed-in customer's number, to save typing (national format). */
  defaultPhone?: string;
  whatsapp: string;
  icons: { search: ReactNode; check: ReactNode; alert: ReactNode; whatsapp: ReactNode };
}

/** Public repair tracking: job number + the phone it was booked with → where the repair is. */
export function RepairTrackForm({ action, defaultPhone, whatsapp, icons }: Props) {
  const lang = useLang();
  const t = T[lang];
  const [state, formAction, pending] = useActionState(action, {});
  const r = state.repair;
  const err = (k: "number" | "phone") => (state.error === k ? t.errors[k] : undefined);
  const a11y = (k: "number" | "phone", hint?: string) => ({
    "aria-invalid": err(k) ? true : undefined,
    "aria-describedby": [hint, err(k) ? `rt-${k}-error` : ""].filter(Boolean).join(" ") || undefined,
  });
  const steps = r ? trackSteps(r) : [];
  const current = r ? steps.indexOf(r.state) : -1;
  const waText = encodeURIComponent(r ? `Hello Deed, about my repair ${r.number}.` : "Hello Deed, about my repair.");
  return (
    <>
      <form action={formAction} className="card lookup-form lookup-form-2" noValidate>
        <div className="field">
          <label htmlFor="rt-number">{t.number}</label>
          <span className="hint" id="rt-number-hint">
            {t.numberHint}
          </span>
          <input id="rt-number" name="number" defaultValue={state.number ?? ""} key={`n${state.number ?? ""}`} required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={60} className="mono-input" {...a11y("number", "rt-number-hint")} />
          {err("number") ? (
            <span className="error" id="rt-number-error">
              {err("number")}
            </span>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="rt-phone">{t.phone}</label>
          <div className={`phone-field${err("phone") ? " is-invalid" : ""}`}>
            <span className="phone-prefix" aria-hidden="true">
              🇰🇪 +254
            </span>
            <input id="rt-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="712 345 678" defaultValue={state.phone ?? defaultPhone ?? ""} key={`p${state.phone ?? ""}`} required maxLength={30} {...a11y("phone")} />
          </div>
          {err("phone") ? (
            <span className="error" id="rt-phone-error">
              {err("phone")}
            </span>
          ) : null}
        </div>
        <button className="btn btn-primary btn-lg" type="submit" disabled={pending} aria-busy={pending}>
          {icons.search} {pending ? t.tracking : t.track}
        </button>
      </form>

      <div aria-live="polite">
        {state.error && state.error !== "number" && state.error !== "phone" ? (
          <p className={`notice ${state.error === "not_found" ? "notice-info" : "notice-warning"}`} role="status" style={{ marginTop: 16 }}>
            {icons.alert}
            <span>{t.errors[state.error]}</span>
          </p>
        ) : null}
        {r ? (
          <section className="card lookup-result" aria-label={t.repairOf(r.number)}>
            <div className="lookup-result-top">
              <div>
                <p className="t-small t-muted mono">{t.repairOf(r.number)}</p>
                <h2 className="t-h3">{r.device}</h2>
                <p className="t-small t-muted">
                  {[r.serialMasked ? `S/N ${r.serialMasked}` : null, r.underWarranty ? t.warrantyJob : null].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className={`status-chip ${r.state === "quote_ready" ? "tone-warning" : r.state === "ready" || r.state === "collected" ? "tone-success" : r.state === "declined" || r.state === "cancelled" ? "tone-muted" : "tone-info"}`}>{t.status[r.state]}</span>
            </div>

            {r.state === "quote_ready" ? (
              <div className="notice notice-warning" style={{ marginTop: 14 }}>
                {icons.alert}
                <span>
                  <strong>{r.quote ? t.quote(KES_NUMBER.format(r.quote)) : t.status.quote_ready}</strong>
                  <span style={{ display: "block", marginTop: 4 }}>{t.approveNote}</span>
                  <a className="btn btn-primary btn-sm" style={{ marginTop: 10 }} href={`/api/portal?to=repair&ref=${encodeURIComponent(r.number)}`}>
                    {t.approve}
                  </a>
                </span>
              </div>
            ) : r.quote && r.state !== "declined" && r.state !== "cancelled" ? (
              <p className="t-small t-body2" style={{ marginTop: 10 }}>
                {t.quote(KES_NUMBER.format(r.quote))}
              </p>
            ) : null}
            {r.expectedBy ? (
              <p className="t-body2" style={{ marginTop: 10 }}>
                <strong>{t.expected(formatDate(r.expectedBy, lang))}</strong>
              </p>
            ) : null}

            <p className="eyebrow" style={{ marginTop: 20 }}>
              {t.progress}
            </p>
            <ol className="route">
              {steps.map((s, i) => {
                const end = REPAIR_ENDS.includes(r.state);
                const status = i < current ? "done" : i === current ? (end ? "done" : "now") : "next";
                const at = r.steps[s];
                return (
                  <li key={s} className={`route-step is-${status}`} aria-current={i === current ? "step" : undefined}>
                    <span className="route-dot">{status === "done" ? icons.check : i + 1}</span>
                    <div>
                      <strong>{t.status[s]}</strong>
                      {status !== "next" ? <span className="t-small t-muted">{t.hint[s]}</span> : null}
                    </div>
                    <span className="t-small t-muted">{at && status !== "next" ? formatDateTime(at, lang) : status === "now" ? t.now : ""}</span>
                  </li>
                );
              })}
            </ol>

            {r.reported ? (
              <p className="t-small t-muted">
                <strong>{t.reported}:</strong> {r.reported}
              </p>
            ) : null}
            <p className="t-small" style={{ marginTop: 12 }}>
              {t.help}{" "}
              <a className="text-link" href={`${whatsapp}?text=${waText}`}>
                {icons.whatsapp} {t.whatsapp}
              </a>
            </p>
          </section>
        ) : null}
      </div>
    </>
  );
}
