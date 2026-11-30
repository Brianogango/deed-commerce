"use client";

import { useState, useTransition } from "react";

import { continueFromLinkAction } from "@/app/[lang]/xpress/pay/[token]/actions";

export function ContinueFromLink({ token, signedIn }: { token: string; signedIn: boolean }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy} onClick={() => start(async () => setError((await continueFromLinkAction(token))?.error ?? null))}>
        {busy ? "Opening checkout…" : signedIn ? "Continue to pay" : "Sign in with your phone to pay"}
      </button>
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
