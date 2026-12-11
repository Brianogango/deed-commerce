"use client";

import { useActionState } from "react";

import { sendCode, type SignInState } from "@/app/[lang]/sign-in/actions";

export function PhoneForm({
  next,
  t,
  action: submit = sendCode,
}: {
  next: string;
  t?: { phone: string; sending: string; sendCode: string };
  /** Another sender, e.g. a code to a new number. Defaults to the sign-in code. */
  action?: (prev: SignInState, form: FormData) => Promise<SignInState>;
}) {
  const [state, action, pending] = useActionState<SignInState, FormData>(submit, {});
  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="phone">{t?.phone ?? "Phone number"}</label>
        <div className={`phone-field${state.error ? " is-invalid" : ""}`}>
          <span className="phone-prefix" aria-hidden="true">
            🇰🇪 +254
          </span>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="712 345 678"
            defaultValue={state.phone}
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? "phone-error" : undefined}
            autoFocus
            required
          />
        </div>
        {state.error ? (
          <span className="error" id="phone-error" role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending} aria-busy={pending}>
        {pending ? (t?.sending ?? "Sending…") : (t?.sendCode ?? "Send code")}
      </button>
    </form>
  );
}
