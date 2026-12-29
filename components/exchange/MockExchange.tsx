"use client";

import { useTransition } from "react";

import { mockExchangeAction } from "@/app/[lang]/account/exchange/actions";

/** Test sites only: stands in for ERP After-sales staff. */
export function MockExchange({ id, state }: { id: string; state: string }) {
  const [busy, start] = useTransition();
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: play After-sales staff (mock ERP)</strong>
      <div className="chips">
        <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockExchangeAction(id, false))}>
          {state === "requested" ? "Approve" : "Complete exchange"}
        </button>
        {state === "requested" ? (
          <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockExchangeAction(id, true))}>
            Decline
          </button>
        ) : null}
      </div>
    </div>
  );
}
