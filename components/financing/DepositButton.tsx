"use client";

import { useActionState } from "react";

import { type DepositState, payDepositAction } from "@/app/[lang]/account/financing/actions";

/** "Pay deposit" (A3.8): sends the M-Pesa prompt for the partner's deposit. */
export function DepositButton({ applicationId, phone, label, sending, sentText }: { applicationId: string; phone: string; label: string; sending: string; sentText: string }) {
  const [state, action, pending] = useActionState<DepositState, FormData>(payDepositAction.bind(null, applicationId), {});
  return (
    <form action={action} className="fin-pay">
      <input type="hidden" name="phone" value={phone} />
      {state.error ? (
        <p className="error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.sent ? (
        <p className="notice notice-info" role="status">
          {sentText}
        </p>
      ) : (
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending} aria-busy={pending}>
          {pending ? sending : label}
        </button>
      )}
    </form>
  );
}
