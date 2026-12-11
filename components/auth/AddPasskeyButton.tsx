"use client";

import type { PublicKeyCredentialCreationOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** "Add a passkey": the phone or computer makes one with its fingerprint, face or screen lock. */
export function AddPasskeyButton({
  getOptions,
  save,
  confirmHref,
  t,
  className = "btn btn-secondary btn-sm",
}: {
  getOptions: () => Promise<PublicKeyCredentialCreationOptionsJSON | { error: string }>;
  save: (r: RegistrationResponseJSON) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Where to prove it's you first, when the server asks. */
  confirmHref: string;
  t: { label: string; waiting: string; failed: string; unsupported: string; added: string };
  className?: string;
}) {
  const router = useRouter();
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setSupported("PublicKeyCredential" in window);
  }, []);

  if (!supported) return <p className="t-small t-muted">{t.unsupported}</p>;

  async function go() {
    setBusy(true);
    setMsg(null);
    try {
      const options = await getOptions();
      if ("error" in options) {
        if (options.error === "confirm") {
          window.location.assign(confirmHref);
          return;
        }
        setMsg({ ok: false, text: options.error });
      } else {
        const { startRegistration } = await import("@simplewebauthn/browser");
        const r = await save(await startRegistration({ optionsJSON: options }));
        setMsg(r.ok ? { ok: true, text: t.added } : { ok: false, text: r.error });
        if (r.ok) router.refresh();
      }
    } catch (e) {
      const name = (e as Error)?.name;
      setMsg(name === "NotAllowedError" || name === "AbortError" ? null : { ok: false, text: t.failed });
    }
    setBusy(false);
  }

  return (
    <div className="stack-2">
      <button type="button" className={className} onClick={go} disabled={busy} aria-busy={busy}>
        {busy ? t.waiting : t.label}
      </button>
      {msg ? (
        <p className={msg.ok ? "notice notice-success" : "error"} role={msg.ok ? "status" : "alert"} style={msg.ok ? undefined : { color: "var(--error)", fontSize: 14 }}>
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
