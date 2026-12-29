"use client";

import Link from "next/link";
import { type ReactNode, useActionState, useRef, useState } from "react";

import { handoverAction, type HandoverState } from "@/app/[lang]/xpress/app/actions";

/**
 * Collection hand-over (A5.5): ask the customer for their 4-digit code.
 * The agent never sees the code; the server only says whether it matched.
 * Five tries, then a 15-minute lock.
 */
export function HandoverForm({ order, supportHref, icons }: { order: string; supportHref: string; icons: { check: ReactNode; xmark: ReactNode } }) {
  const [state, action, pending] = useActionState<HandoverState, FormData>(handoverAction, { status: "idle" });
  const [digits, setDigits] = useState(["", "", "", ""]);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join("");

  if (state.status === "released") {
    return (
      <div className="outcome receipt-in" role="status" style={{ margin: "24px auto" }}>
        <span className="outcome-mark ok">{icons.check}</span>
        <h2 className="t-h2">Released</h2>
        <p className="t-body2">Order {order} is complete. Your KES 100 fee becomes due after the return window.</p>
        <Link href="/xpress/app/parcels" className="btn btn-outline btn-block">
          Back to parcels
        </Link>
      </div>
    );
  }
  if (state.status === "locked") {
    return (
      <div className="outcome" role="alert" style={{ margin: "24px auto" }}>
        <span className="outcome-mark bad">{icons.xmark}</span>
        <h2 className="t-h2">Locked for 15 minutes</h2>
        <p className="t-body2">
          Too many wrong codes. The customer can ask for a new code by SMS. Deed staff can unlock it after checking ID and the order number
          {state.until ? ` (unlocks at ${new Date(state.until).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })})` : ""}.
        </p>
        <a className="btn btn-outline btn-block" href={supportHref}>
          Call Deed support
        </a>
      </div>
    );
  }

  return (
    <form action={action} className="stack-4">
      <input type="hidden" name="order" value={order} />
      <input type="hidden" name="code" value={code} />
      {state.status === "wrong" ? (
        <div className="notice notice-error" role="alert">
          {icons.xmark}
          <span>
            <strong>Code not accepted · {state.triesLeft} {state.triesLeft === 1 ? "try" : "tries"} left.</strong> Check the customer has the SMS from Deed. After 5 wrong codes the order locks for 15 minutes.
          </span>
        </div>
      ) : null}
      {state.status === "blocked" ? (
        <p className="notice notice-error" role="alert">
          {state.message}
        </p>
      ) : null}
      <fieldset className="otp otp-4">
        <legend className="t-h3" style={{ marginBottom: 10 }}>
          Ask the customer for their 4-digit code
        </legend>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={d}
            inputMode="numeric"
            maxLength={1}
            autoComplete="off"
            aria-label={`Digit ${i + 1}`}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(-1);
              setDigits((x) => x.map((y, j) => (j === i ? v : y)));
              if (v && i < 3) refs.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            }}
          />
        ))}
      </fieldset>
      <p className="t-small t-muted">Hand over only when the customer has checked the item. Releasing completes the order: your KES 100 fee becomes due.</p>
      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending || code.length < 4} aria-busy={pending}>
        {pending ? "Checking…" : "Release order"}
      </button>
    </form>
  );
}
