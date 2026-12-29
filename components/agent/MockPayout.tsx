"use client";

import { useTransition } from "react";

import { mockPayoutAction } from "@/app/[lang]/xpress/app/agent-actions";

export function MockPayout() {
  const [busy, start] = useTransition();
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: the ERP&apos;s weekly payout run</strong>
      <div className="chips">
        <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockPayoutAction())}>
          Pay what&apos;s due
        </button>
      </div>
    </div>
  );
}
