"use client";

import { useActionState } from "react";

import { verifyPastOrder, type VerifyState } from "@/app/[lang]/account/actions";

export function VerifyForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyPastOrder, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="orderNumber">The number of a past order</label>
        <span className="hint">It starts with DC-, on your SMS receipt.</span>
        <input id="orderNumber" name="orderNumber" placeholder="DC-10482" autoCapitalize="characters" aria-invalid={state.error ? true : undefined} />
        {state.error ? (
          <span className="error" role="alert">
            {state.error}
          </span>
        ) : null}
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Checking…" : "Confirm"}
      </button>
    </form>
  );
}
