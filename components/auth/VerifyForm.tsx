"use client";

import { useActionState } from "react";

import { verifyPastOrder, type VerifyState } from "@/app/[lang]/account/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: { label: "The number of a past order", hint: "It starts with DC-, on your SMS receipt.", checking: "Checking…", confirm: "Confirm" },
  sw: { label: "Namba ya oda ya zamani", hint: "Inaanza na DC-, kwenye risiti yako ya SMS.", checking: "Inakagua…", confirm: "Thibitisha" },
});

export function VerifyForm({ next }: { next: string }) {
  const t = T[useLang()];
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyPastOrder, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="orderNumber">{t.label}</label>
        <span className="hint">{t.hint}</span>
        <input id="orderNumber" name="orderNumber" placeholder="DC-10482" autoCapitalize="characters" aria-invalid={state.error ? true : undefined} />
        {state.error ? (
          <span className="error" role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending} aria-busy={pending}>
        {pending ? t.checking : t.confirm}
      </button>
    </form>
  );
}
