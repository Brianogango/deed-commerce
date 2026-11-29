"use client";

import { useActionState } from "react";

import { saveWelcome, type WelcomeState } from "@/app/sign-in/actions";

export function WelcomeForm({ next, name, email }: { next: string; name?: string; email?: string }) {
  const [state, action, pending] = useActionState<WelcomeState, FormData>(saveWelcome, {});
  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="name">Name</label>
        <input id="name" name="name" autoComplete="name" defaultValue={name} required autoFocus aria-invalid={state.error ? true : undefined} />
      </div>
      <div className="field">
        <label htmlFor="email">Email (optional)</label>
        <input id="email" name="email" type="email" autoComplete="email" placeholder="For receipts" defaultValue={email} />
      </div>
      {state.error ? (
        <p className="error" role="alert" style={{ color: "var(--error)", fontSize: 14 }}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Saving…" : "Continue"}
      </button>
    </form>
  );
}
