"use client";

import { useActionState } from "react";

import { savePrefsAction } from "@/app/[lang]/account/messages/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    message: "Message",
    email: "Email",
    by: (label: string, ch: string) => `${label} by ${ch}`,
    na: "Not available",
    locked: "Order, payment and collection messages can't be switched off. Ticking any channel for offers is your consent to receive them; untick to withdraw it at any time.",
    addEmail: " Add an email address in your profile to get email.",
    today: " We send by SMS today; WhatsApp and email start as soon as they're connected.",
    saving: "Saving…",
    save: "Save preferences",
  },
  sw: {
    message: "Ujumbe",
    email: "Barua pepe",
    by: (label: string, ch: string) => `${label} kwa ${ch}`,
    na: "Haipatikani",
    locked: "Ujumbe wa oda, malipo na kuchukua hauwezi kuzimwa. Kuweka alama kwenye njia yoyote ya ofa ni idhini yako kuzipokea; ondoa alama kuiondoa wakati wowote.",
    addEmail: " Ongeza barua pepe kwenye wasifu wako ili kupata barua pepe.",
    today: " Kwa sasa tunatuma kwa SMS; WhatsApp na barua pepe zitaanza mara zitakapounganishwa.",
    saving: "Inahifadhi…",
    save: "Hifadhi mapendeleo",
  },
});

type Row = { id: string; label: string; locked: boolean; consent: boolean; allowed: string[]; on: string[] };

/** Preferences by channel (A3.11). Locked rows can't be switched off; offers need consent (§20). */
export function MessagePrefsForm({ rows, hasEmail }: { rows: Row[]; hasEmail: boolean }) {
  const t = T[useLang()];
  const CH = [["sms", "SMS"], ["whatsapp", "WhatsApp"], ["email", t.email]] as const;
  const [s, action, pending] = useActionState(savePrefsAction, {});
  return (
    <form action={action} className="stack-3">
      <div className="table-wrap" tabIndex={0}>
        <table className="table prefs-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">{t.message}</span>
              </th>
              {CH.map(([, l]) => (
                <th key={l} scope="col">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.label}</th>
                {CH.map(([c, l]) =>
                  r.allowed.includes(c) ? (
                    <td key={c}>
                      <input type="checkbox" name={`${r.id}:${c}`} defaultChecked={r.on.includes(c)} disabled={r.locked} aria-label={t.by(r.label, l)} />
                    </td>
                  ) : (
                    <td key={c} className="t-muted" aria-label={t.na}>
                      –
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="t-small t-muted">
        {t.locked}
        {hasEmail ? "" : t.addEmail}
        {t.today}
      </p>
      <button type="submit" className="btn btn-secondary" disabled={pending}>
        {pending ? t.saving : t.save}
      </button>
      {s.ok ? (
        <p className="t-small t-success" role="status">
          {s.ok}
        </p>
      ) : null}
    </form>
  );
}
