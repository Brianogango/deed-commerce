"use client";

import type { AuthenticationResponseJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";

type Result = { ok: true; to: string } | { ok: false; error: string };

/**
 * "Sign in with a passkey" (or "Confirm with your passkey"). The WebAuthn
 * helper loads only when tapped, so the sign-in page stays light.
 */
export function PasskeyButton({
  getOptions,
  finish,
  next,
  t,
  className = "btn btn-outline btn-lg btn-block",
}: {
  getOptions: () => Promise<PublicKeyCredentialRequestOptionsJSON | null>;
  finish: (response: AuthenticationResponseJSON, next: string) => Promise<Result>;
  next: string;
  t: { label: string; waiting: string; failed: string; unsupported: string };
  className?: string;
}) {
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "PublicKeyCredential" in window);
  }, []);

  if (!supported) return null;

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const { startAuthentication } = await import("@simplewebauthn/browser");
      const options = await getOptions();
      if (!options) throw new Error("none");
      const response = await startAuthentication({ optionsJSON: options });
      const r = await finish(response, next);
      if (r.ok) {
        window.location.assign(r.to);
        return;
      }
      setError(r.error);
    } catch (e) {
      // Cancelling the device prompt isn't an error worth shouting about.
      const name = (e as Error)?.name;
      setError(name === "NotAllowedError" || name === "AbortError" ? null : t.failed);
    }
    setBusy(false);
  }

  return (
    <div className="stack-2">
      <button type="button" className={className} onClick={go} disabled={busy} aria-busy={busy}>
        {busy ? t.waiting : t.label}
      </button>
      {error ? (
        <p className="error" role="alert" style={{ color: "var(--error)", fontSize: 14 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
