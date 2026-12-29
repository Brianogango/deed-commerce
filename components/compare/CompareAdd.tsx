"use client";

import { useState, useTransition } from "react";

import { quickAddAction } from "@/app/[lang]/cart/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: { failed: "Couldn't add that.", adding: "Adding…", added: "Added ✓", add: "Add to cart" },
  sw: { failed: "Imeshindwa kuongeza.", adding: "Inaongeza…", added: "Imeongezwa ✓", add: "Weka kwenye kikapu" },
});

/** "Add to cart" on the compare table (A1.10): the standard build, like quick add. */
export function CompareAdd({ productId }: { productId: string }) {
  const t = T[useLang()];
  const [busy, start] = useTransition();
  const [state, setState] = useState<{ done?: boolean; error?: string }>({});
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary btn-sm compare-add"
        disabled={busy} aria-busy={busy}
        onClick={() =>
          start(async () => {
            const r = await quickAddAction(productId);
            if (r.status === "added") {
              setState({ done: true });
              window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: r.count, added: [productId] } }));
            } else setState({ error: r.message ?? t.failed });
          })
        }
      >
        {busy ? t.adding : state.done ? t.added : t.add}
      </button>
      {state.error ? (
        <span className="t-small" role="alert" style={{ color: "var(--error)", display: "block" }}>
          {state.error}
        </span>
      ) : null}
    </>
  );
}
