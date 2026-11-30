"use client";

import { useState, useTransition } from "react";

import { quickAddAction } from "@/app/[lang]/cart/actions";

/** "Add to cart" on the compare table (A1.10): the standard build, like quick add. */
export function CompareAdd({ productId }: { productId: string }) {
  const [busy, start] = useTransition();
  const [state, setState] = useState<{ done?: boolean; error?: string }>({});
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary btn-sm compare-add"
        disabled={busy}
        onClick={() =>
          start(async () => {
            const r = await quickAddAction(productId);
            if (r.status === "added") {
              setState({ done: true });
              window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: r.count } }));
            } else setState({ error: r.message ?? "Couldn't add that." });
          })
        }
      >
        {busy ? "Adding…" : state.done ? "Added ✓" : "Add to cart"}
      </button>
      {state.error ? (
        <span className="t-small" role="alert" style={{ color: "var(--error)", display: "block" }}>
          {state.error}
        </span>
      ) : null}
    </>
  );
}
