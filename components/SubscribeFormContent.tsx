"use client";

import { useActionState } from "react";

import Link from "@/components/StoreLink";

import { subscribe, type SubscribeState } from "@/app/actions";

interface Props {
  lang: "en" | "sw";
  /** "See our privacy policy", under the field: signing up is the consent, so it says what for and links here. */
  privacy: string;
  text: { label: string; placeholder: string; button: string; sent: string; invalid: string; failed: string };
}

const initial: SubscribeState = { status: "idle" };

/** Footer email sign-up (A1.1): one field and a button; the result is announced in place. */
export function SubscribeForm({ lang, text, privacy }: Props) {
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
        <button type="submit" className="btn btn-light" disabled={pending} aria-busy={pending}>
          {text.button}
        </button>
      </div>
      <input type="hidden" name="lang" value={lang} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="visually-hidden" aria-hidden="true" />
      <p className="footer-subscribe-privacy">
        <Link href="/privacy">{privacy}</Link>
      </p>
      <p id="footer-email-msg" className="footer-subscribe-msg" role="alert">
        {message}
      </p>
    </form>
  );
}
