"use client";

import { useActionState, useEffect } from "react";

import { saveWelcome, type WelcomeState } from "@/app/[lang]/sign-in/actions";
import { notify } from "@/lib/notify";

/**
 * Name and email: the welcome step after a first sign-in, and "Your details" on the profile.
 * `savedNote` is the profile's confirmation, said in a notice once a save went through.
 */
export function WelcomeForm({ next, name, email, t, savedNote }: { next: string; name?: string; email?: string; t?: { name: string; emailOptional: string; forReceipts: string; saving: string; continue: string }; savedNote?: string }) {
  const [state, action, pending] = useActionState<WelcomeState, FormData>(saveWelcome, {});
  // The profile comes back here after a save (?saved=1): say so once, then drop the flag so a reload is quiet.
  useEffect(() => {
    if (!savedNote) return;
    notify.ok(savedNote);
    const url = new URL(window.location.href);
    if (url.searchParams.has("saved")) {
      url.searchParams.delete("saved");
      window.history.replaceState(null, "", url);
    }
  }, [savedNote]);
  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="name">{t?.name ?? "Name"}</label>
        <input id="name" name="name" autoComplete="name" defaultValue={name} required autoFocus aria-invalid={state.error ? true : undefined} />
      </div>
      <div className="field">
        <label htmlFor="email">{t?.emailOptional ?? "Email (optional)"}</label>
        <input id="email" name="email" type="email" autoComplete="email" placeholder={t?.forReceipts ?? "For receipts"} defaultValue={email} />
      </div>
      {state.error ? (
        <p className="error" role="alert" style={{ color: "var(--error)", fontSize: 14 }}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending} aria-busy={pending}>
        {pending ? (t?.saving ?? "Saving…") : (t?.continue ?? "Continue")}
      </button>
    </form>
  );
}
