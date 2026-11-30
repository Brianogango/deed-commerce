"use client";

import { useActionState } from "react";

import { subscribe, type SubscribeState } from "@/app/actions";

interface Props {
  lang: "en" | "sw";
  text: { label: string; placeholder: string; button: string; sent: string; invalid: string; failed: string };
}

const initial: SubscribeState = { status: "idle" };

/** Footer email sign-up (A1.1): one field and a button; the result is announced in place. */
export function SubscribeForm({ lang, text }: Props) {
  const [state, action, pending] = useActionState(subscribe, initial);

  if (state.status === "sent") {
    return (
      <p className="footer-subscribe-done" role="status">
        {text.sent}
      </p>
    );
  }

  const message = state.status === "invalid" ? text.invalid : state.status === "failed" ? text.failed : "";
  return (
    <form action={action} className="footer-subscribe" noValidate>
      <label htmlFor="footer-email" className="visually-hidden">
        {text.label}
      </label>
      <div className="footer-subscribe-row">
        <input
          id="footer-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder={text.placeholder}
          defaultValue={state.email}
          required
          maxLength={200}
          aria-invalid={state.status === "invalid" || undefined}
          aria-describedby={message ? "footer-email-msg" : undefined}
        />
        <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
          {text.button}
        </button>
      </div>
      <input type="hidden" name="lang" value={lang} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="visually-hidden" aria-hidden="true" />
      <p id="footer-email-msg" className="footer-subscribe-msg" role="alert">
        {message}
      </p>
    </form>
  );
}
