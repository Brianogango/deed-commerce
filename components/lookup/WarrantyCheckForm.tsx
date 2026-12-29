"use client";

import { type ReactNode, useActionState } from "react";

import type { WarrantyCheckState } from "@/app/[lang]/warranty/actions";
import { useLang } from "@/components/LangProvider";
import { formatLongDate } from "@/lib/format";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    serial: "Serial number",
    hint: "On the sticker under the laptop (S/N), on the box, or on your Deed receipt.",
    check: "Check cover",
    checking: "Checking…",
    errors: {
      invalid: "Enter the serial number as printed, for example 5CG8301KXY.",
      not_found: "We can't find a Deed warranty for that serial number. Check it letter by letter (0 and O, 1 and I look alike). Cover starts when you collect, so a machine collected today can take a few minutes to show.",
      limited: "That's a lot of checks in a short time. Try again in a few minutes.",
      unavailable: "We can't check warranties right now. Try again shortly, or send us the serial on WhatsApp.",
    },
    covered: "Covered",
    ended: "Cover ended",
    voided: "Not covered",
    until: (d: string) => `Covered until ${d}`,
    daysLeft: (n: number) => `${n} ${n === 1 ? "day" : "days"} of cover left`,
    endedOn: (d: string) => `Cover ended on ${d}. Repairs are charged as normal, with a written quote first.`,
    voidText: "This warranty was cancelled, usually because the machine was returned or exchanged. If that looks wrong, send us the serial on WhatsApp.",
    term: (m: number, d: string) => `${m}-month warranty · from ${d}`,
    serialShown: (s: string) => `S/N ${s}`,
  },
  sw: {
    serial: "Namba ya serial",
    hint: "Kwenye kibandiko chini ya laptop (S/N), kwenye boksi, au kwenye risiti yako ya Deed.",
    check: "Angalia dhamana",
    checking: "Inaangalia…",
    errors: {
      invalid: "Andika namba ya serial kama ilivyochapishwa, kwa mfano 5CG8301KXY.",
      not_found: "Hatupati dhamana ya Deed kwa namba hiyo ya serial. Ikague herufi moja moja (0 na O, 1 na I zinafanana). Dhamana inaanza ukichukua, kwa hivyo mashine uliyochukua leo inaweza kuchukua dakika chache kuonekana.",
      limited: "Umeangalia mara nyingi kwa muda mfupi. Jaribu tena baada ya dakika chache.",
      unavailable: "Hatuwezi kuangalia dhamana kwa sasa. Jaribu tena baada ya muda mfupi, au ututumie serial kwa WhatsApp.",
    },
    covered: "Ina dhamana",
    ended: "Dhamana imeisha",
    voided: "Haina dhamana",
    until: (d: string) => `Ina dhamana hadi ${d}`,
    daysLeft: (n: number) => `Siku ${n} za dhamana zimebaki`,
    endedOn: (d: string) => `Dhamana iliisha ${d}. Matengenezo yanalipiwa kama kawaida, ukipewa bei ya maandishi kwanza.`,
    voidText: "Dhamana hii ilisitishwa, mara nyingi kwa sababu mashine ilirudishwa au ilibadilishwa. Kama unaona si sahihi, ututumie serial kwa WhatsApp.",
    term: (m: number, d: string) => `Dhamana ya miezi ${m} · kuanzia ${d}`,
    serialShown: (s: string) => `S/N ${s}`,
  },
});

interface Props {
  action: (state: WarrantyCheckState, form: FormData) => Promise<WarrantyCheckState>;
  icons: { search: ReactNode; covered: ReactNode; notCovered: ReactNode; alert: ReactNode };
  /** Shown under a result: what to do next (sign in for the certificate, book a repair). */
  next: ReactNode;
}

/** The public warranty check: a serial in, the cover and dates out (nothing about the buyer). */
export function WarrantyCheckForm({ action, icons, next }: Props) {
  const lang = useLang();
  const t = T[lang];
  const [state, formAction, pending] = useActionState(action, {});
  const r = state.result;
  const fieldError = state.error === "invalid" ? t.errors.invalid : undefined;
  const day = (iso: string) => formatLongDate(iso, lang);
  return (
    <>
      <form action={formAction} className="card lookup-form" noValidate>
        <div className="field">
          <label htmlFor="wc-serial">{t.serial}</label>
          <span className="hint" id="wc-serial-hint">
            {t.hint}
          </span>
          <input
            id="wc-serial"
            name="serial"
            defaultValue={state.serial ?? ""}
            key={state.serial ?? ""}
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={60}
            className="mono-input"
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={`wc-serial-hint${fieldError ? " wc-serial-error" : ""}`}
          />
          {fieldError ? (
            <span className="error" id="wc-serial-error">
              {fieldError}
            </span>
          ) : null}
        </div>
        <button className="btn btn-primary btn-lg" type="submit" disabled={pending} aria-busy={pending}>
          {icons.search} {pending ? t.checking : t.check}
        </button>
      </form>

      <div aria-live="polite">
        {state.error && state.error !== "invalid" ? (
          <p className={`notice ${state.error === "not_found" ? "notice-info" : "notice-warning"}`} role="status" style={{ marginTop: 16 }}>
            {icons.alert}
            <span>{t.errors[state.error]}</span>
          </p>
        ) : null}
        {r ? (
          <section className={`card lookup-result cover-${r.status}`} aria-label={r.product}>
            <div className="lookup-result-head">
              <span className="lookup-mark" aria-hidden="true">
                {r.status === "active" ? icons.covered : icons.notCovered}
              </span>
              <div>
                <span className={`status-chip ${r.status === "active" ? "tone-success" : r.status === "void" ? "tone-error" : "tone-muted"}`}>{r.status === "active" ? t.covered : r.status === "expired" ? t.ended : t.voided}</span>
                <h2 className="t-h3" style={{ marginTop: 8 }}>
                  {r.product}
                </h2>
                {r.serialMasked ? <p className="t-small t-muted">{t.serialShown(r.serialMasked)}</p> : null}
              </div>
            </div>
            {r.status === "active" ? (
              <p className="lookup-headline">
                <strong>{t.until(day(r.endDate))}</strong>
                <span className="t-body2">{t.daysLeft(r.daysLeft)}</span>
              </p>
            ) : (
              <p className="t-body2" style={{ marginTop: 14 }}>
                {r.status === "expired" ? t.endedOn(day(r.endDate)) : t.voidText}
              </p>
            )}
            {r.months > 0 ? <p className="t-small t-muted">{t.term(r.months, day(r.startDate))}</p> : null}
            <div className="lookup-next">{next}</div>
          </section>
        ) : null}
      </div>
    </>
  );
}
