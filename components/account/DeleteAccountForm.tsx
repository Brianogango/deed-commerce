"use client";

import { useActionState } from "react";

import { deleteAccount, type DeleteState } from "@/app/[lang]/account/profile/actions";

/** Delete account (A3.11): a destructive action, so it asks for a tick first and says what stays (§14.3 danger). */
export function DeleteAccountForm({ t }: { t: { confirm: string; button: string; deleting: string } }) {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteAccount, {});
  return (
    <form action={action} className="stack-3">
      <label className="check-row">
        <input type="checkbox" name="confirm" value="yes" aria-describedby={state.error ? "delete-error" : undefined} />
        <span>{t.confirm}</span>
      </label>
      {state.error ? (
        <p className="error" id="delete-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <div>
        <button type="submit" className="btn btn-danger" disabled={pending} aria-busy={pending}>
          {pending ? t.deleting : t.button}
        </button>
      </div>
    </form>
  );
}
