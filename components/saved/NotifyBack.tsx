"use client";

import { type ReactNode, useState, useTransition } from "react";

import { notifyWhenBackAction } from "@/app/[lang]/account/saved/actions";
import { useText } from "@/components/LangProvider";

/**
 * "Notify me when it's back" on a sold-out product: one SMS when it can be bought again (for a sold
 * renewed unit, when another of that model is tested). Guests sign in first and come back here.
 */
export function NotifyBack({ productId, icon, label }: { productId: string; icon: ReactNode; label?: string }) {
  const t = useText({
    en: { notify: "Notify me when it's back", done: "Done. We'll text you once when it's back in stock.", manage: "Saved items" },
    sw: { notify: "Nijulishe ikirudi", done: "Sawa. Tutakutumia SMS mara moja ikirudi stoo.", manage: "Vilivyohifadhiwa" },
  });
  const [state, setState] = useState<{ done?: boolean; error?: string }>({});
  const [busy, start] = useTransition();
  if (state.done)
    return (
      <p className="notice notice-success" role="status">
        {t.done} <a href="/account/saved">{t.manage}</a>
      </p>
    );
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary btn-block"
        disabled={busy}
        aria-busy={busy}
        onClick={() =>
          start(async () => {
            const r = await notifyWhenBackAction(productId);
            const back = encodeURIComponent(window.location.pathname);
            if (r.signIn) window.location.assign(`/sign-in?next=${back}`);
            else if (r.needPhone) window.location.assign(`/account/security/phone?next=${back}`);
            else if (r.ok) setState({ done: true });
            else setState({ error: r.error });
          })
        }
      >
        {icon} {label ?? t.notify}
      </button>
      {state.error ? (
        <p className="t-small" role="alert" style={{ color: "var(--error)" }}>
          {state.error}
        </p>
      ) : null}
    </>
  );
}
