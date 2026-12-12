"use client";

import { useActionState } from "react";

import type { SignInState } from "@/app/[lang]/sign-in/actions";

/** One email field and a button: email sign-in, or confirming an address on the account. */
export function EmailForm({
  next,
  action: submit,
  t,
  defaultEmail,
  primary = false,
  autoFocus = true,
}: {
  next: string;
  action: (prev: SignInState, form: FormData) => Promise<SignInState>;
  t: { email: string; sending: string; sendCode: string };
  defaultEmail?: string;
  primary?: boolean;
  autoFocus?: boolean;
}) {
  const [state, action, pending] = useActionState<SignInState, FormData>(submit, {});
  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="email">{t.email}</label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          defaultValue={state.phone ?? defaultEmail}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "email-error" : undefined}
          autoFocus={autoFocus}
          required
        />
        {state.error ? (
          <span className="error" id="email-error" role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      <button type="submit" className={`btn ${primary ? "btn-primary" : "btn-secondary"} btn-lg btn-block`} disabled={pending} aria-busy={pending}>
        {pending ? t.sending : t.sendCode}
      </button>
    </form>
  );
}
