"use client";

import { useActionState } from "react";

import { savePrefsAction } from "@/app/[lang]/account/messages/actions";

type Row = { id: string; label: string; locked: boolean; consent: boolean; allowed: string[]; on: string[] };
const CH = [
  ["sms", "SMS"],
  ["whatsapp", "WhatsApp"],
  ["email", "Email"],
] as const;

/** Preferences by channel (A3.11). Locked rows can't be switched off; offers need consent (§20). */
export function MessagePrefsForm({ rows, hasEmail }: { rows: Row[]; hasEmail: boolean }) {
  const [s, action, pending] = useActionState(savePrefsAction, {});
  return (
    <form action={action} className="stack-3">
      <div className="table-wrap">
        <table className="table prefs-table">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Message</span>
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
                      <input type="checkbox" name={`${r.id}:${c}`} defaultChecked={r.on.includes(c)} disabled={r.locked} aria-label={`${r.label} by ${l}`} />
                    </td>
                  ) : (
                    <td key={c} className="t-muted" aria-label="Not available">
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
        Order, payment and collection messages can&apos;t be switched off. Ticking any channel for offers is your consent to receive them; untick to withdraw it at any time.
        {hasEmail ? "" : " Add an email address in your profile to get email."} We send by SMS today; WhatsApp and email start as soon as they&apos;re connected.
      </p>
      <button type="submit" className="btn btn-secondary" disabled={pending}>
        {pending ? "Saving…" : "Save preferences"}
      </button>
      {s.ok ? (
        <p className="t-small t-success" role="status">
          {s.ok}
        </p>
      ) : null}
    </form>
  );
}
