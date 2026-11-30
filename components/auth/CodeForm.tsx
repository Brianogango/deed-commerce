"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { checkCode, type SignInState } from "@/app/[lang]/sign-in/actions";

/** Six boxes, one digit each; paste and SMS autofill fill them all (A2.1). */
export function CodeForm({ next, t }: { next: string; t?: { sixDigit: string; digit: string; checking: string; continue: string } }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(checkCode, {});
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const code = digits.join("");

  useEffect(() => {
    if (state.error) {
      setDigits(Array(6).fill(""));
      refs.current[0]?.focus();
    }
  }, [state]);

  useEffect(() => {
    if (code.length === 6 && !pending) formRef.current?.requestSubmit();
    // Submit once when the sixth digit arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const fill = (start: number, text: string) => {
    const clean = text.replace(/\D/g, "").slice(0, 6 - start);
    if (!clean) return;
    setDigits((d) => {
      const n = [...d];
      clean.split("").forEach((c, i) => (n[start + i] = c));
      return n;
    });
    refs.current[Math.min(5, start + clean.length)]?.focus();
  };

  return (
    <form ref={formRef} action={action} className="stack-4">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="code" value={code} />
      <fieldset className="otp" aria-describedby={state.error ? "code-error" : undefined}>
        <legend className="visually-hidden">{t?.sixDigit ?? "Six-digit code"}</legend>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={d}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={(t?.digit ?? "Digit {n}").replace("{n}", String(i + 1))}
            maxLength={i === 0 ? 6 : 1}
            autoFocus={i === 0}
            aria-invalid={state.error ? true : undefined}
            onChange={(e) => {
              const v = e.target.value;
              if (v.length > 1) return fill(i, v);
              setDigits((x) => {
                const n = [...x];
                n[i] = v.replace(/\D/g, "");
                return n;
              });
              if (v && i < 5) refs.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            }}
            onPaste={(e) => {
              e.preventDefault();
              fill(i, e.clipboardData.getData("text"));
            }}
          />
        ))}
      </fieldset>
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
