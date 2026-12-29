"use client";

import { useState, useTransition } from "react";

import { continueFromLinkAction } from "@/app/[lang]/xpress/pay/[token]/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: { opening: "Opening checkout…", pay: "Continue to pay", signIn: "Sign in with your phone to pay" },
  sw: { opening: "Tunafungua malipo…", pay: "Endelea kulipa", signIn: "Ingia kwa simu yako ili ulipe" },
});

export function ContinueFromLink({ token, signedIn }: { token: string; signedIn: boolean }) {
  const t = T[useLang()];
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy} aria-busy={busy} onClick={() => start(async () => setError((await continueFromLinkAction(token))?.error ?? null))}>
        {busy ? t.opening : signedIn ? t.pay : t.signIn}
      </button>
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
