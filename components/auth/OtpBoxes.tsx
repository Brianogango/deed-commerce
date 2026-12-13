"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";

const LEN = 6;

function calm() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Six boxes, one digit each, posted as one field. Paste and SMS autofill fill
 * them all. When the sixth digit lands the form submits itself (unless
 * `ready` says another field still needs filling); while it is being checked
 * the boxes ripple, and a wrong code shakes them and clears them for a retry.
 * A full code that is waiting on something else glows softly ("waiting").
 */
export function OtpBoxes({
  name = "code",
  legend = "Six-digit code",
  digitLabel = "Digit {n}",
  pending,
  result,
  error,
  autoFocus = true,
  ready,
  onNotReady,
  onCodeChange,
}: {
  name?: string;
  legend?: string;
  digitLabel?: string;
  pending: boolean;
  /** The action's latest result; a new one with `error` set clears the boxes. */
  result: unknown;
  error?: string;
  autoFocus?: boolean;
  /** Checked before submitting on its own, e.g. "is the password filled in?" */
  ready?: (form: HTMLFormElement) => boolean;
  /** The sixth digit landed but `ready` said no: point the person at what's missing. */
  onNotReady?: (form: HTMLFormElement) => void;
  onCodeChange?: (code: string) => void;
}) {
  const [digits, setDigits] = useState<string[]>(Array(LEN).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const boxRef = useRef<HTMLFieldSetElement>(null);
  const code = digits.join("");

  useEffect(() => {
    if (!error) return;
    setDigits(Array(LEN).fill(""));
    onCodeChange?.("");
    refs.current[0]?.focus();
    if (!calm()) {
      boxRef.current?.animate(
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-8px)" },
          { transform: "translateX(7px)" },
          { transform: "translateX(-5px)" },
          { transform: "translateX(3px)" },
          { transform: "translateX(0)" },
        ],
        { duration: 360, easing: "cubic-bezier(.36,.07,.19,.97)" },
      );
    }
    // Only when a new result comes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  useEffect(() => {
    onCodeChange?.(code);
    if (code.length !== LEN || pending) return;
    const form = boxRef.current?.form;
    if (!form) return;
    if (ready && !ready(form)) return onNotReady?.(form);
    form.requestSubmit();
    // Submit once, when the sixth digit arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const fill = (start: number, text: string) => {
    const clean = text.replace(/\D/g, "").slice(0, LEN - start);
    if (!clean) return;
    setDigits((d) => {
      const n = [...d];
      clean.split("").forEach((c, i) => (n[start + i] = c));
      return n;
    });
    refs.current[Math.min(LEN - 1, start + clean.length)]?.focus();
  };

  const full = code.length === LEN;
  const formReady = full && (!ready || (boxRef.current?.form ? ready(boxRef.current.form) : true));
  const state = pending ? "checking" : error && !code ? "error" : full ? (formReady ? "full" : "waiting") : undefined;

  return (
    <>
    {/* Outside the fieldset: a disabled fieldset would leave it out of the post. */}
    <input type="hidden" name={name} value={code} />
    <fieldset ref={boxRef} className="otp" data-state={state} aria-busy={pending || undefined} disabled={pending}>
      <legend className="visually-hidden">{legend}</legend>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          style={{ "--i": i } as CSSProperties}
          data-filled={d ? "" : undefined}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={digitLabel.replace("{n}", String(i + 1))}
          maxLength={i === 0 ? LEN : 1}
          autoFocus={autoFocus && i === 0}
          aria-invalid={error && !code ? true : undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = e.target.value;
            if (v.length > 1) return fill(i, v);
            const c = v.replace(/\D/g, "");
            setDigits((x) => {
              const n = [...x];
              n[i] = c;
              return n;
            });
            if (c && i < LEN - 1) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowRight" && i < LEN - 1) refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            fill(i, e.clipboardData.getData("text"));
          }}
        />
      ))}
    </fieldset>
    </>
  );
}
