"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";

import { checkCode, type SignInState, switchToPhoneSignIn } from "@/app/[lang]/sign-in/actions";
import { OtpBoxes } from "@/components/auth/OtpBoxes";

/** Six boxes, one digit each; paste and SMS autofill fill them all, and the sixth digit submits (A2.1). */
export function CodeForm({
  next,
  t,
  action: submit = checkCode,
  fields,
}: {
  next: string;
  t?: { sixDigit: string; digit: string; checking: string; continue: string; usePhoneAccount?: string };
  /** Another check, e.g. an email code. Defaults to the SMS sign-in code. */
  action?: (prev: SignInState, form: FormData) => Promise<SignInState>;
  /** Hidden values the action needs, e.g. which channel the code went to. */
  fields?: Record<string, string>;
}) {
  const [state, action, pending] = useActionState<SignInState, FormData>(submit, {});
  const [code, setCode] = useState("");

  return (
    <>
    <form action={action} className="stack-4">
      <input type="hidden" name="next" value={next} />
      {Object.entries(fields ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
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
    {state.signInWithPhone ? (
      <form action={switchToPhoneSignIn}>
        <SubmitButton className="btn btn-outline btn-block">
          {t?.usePhoneAccount ?? "Sign in with that number instead"}
        </SubmitButton>
      </form>
    ) : null}
    </>
  );
}
