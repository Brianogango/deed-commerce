"use client";

import { useActionState, useState } from "react";

import { checkCode, type SignInState } from "@/app/[lang]/sign-in/actions";
import { OtpBoxes } from "@/components/auth/OtpBoxes";

/** Six boxes, one digit each; paste and SMS autofill fill them all, and the sixth digit submits (A2.1). */
export function CodeForm({ next, t }: { next: string; t?: { sixDigit: string; digit: string; checking: string; continue: string } }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(checkCode, {});
  const [code, setCode] = useState("");

  return (
    <form action={action} className="stack-4">
      <input type="hidden" name="next" value={next} />
      <OtpBoxes legend={t?.sixDigit} digitLabel={t?.digit} pending={pending} result={state} error={state.error} onCodeChange={setCode} />
      {state.error ? (
        <p className="error" id="code-error" role="alert" style={{ color: "var(--error)", fontSize: 14 }}>
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending || code.length < 6} aria-busy={pending}>
        {pending ? (t?.checking ?? "Checking…") : (t?.continue ?? "Continue")}
      </button>
    </form>
  );
}
