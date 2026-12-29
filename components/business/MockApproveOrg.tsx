"use client";

import { useTransition } from "react";

import { mockDecideCreditAction, mockMarkPaidAction, mockReviewOrgAction } from "@/app/b/portal-actions";

/** Test sites only: play Deed's side in the ERP. */
export function MockApproveOrg() {
  const [busy, start] = useTransition();
  return (
    <span className="chips">
      <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockReviewOrgAction("active"))}>
        {busy ? "Working…" : "Test site: Deed approves this organisation (mock)"}
      </button>
      <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockReviewOrgAction("declined"))}>
        Test site: Deed declines it (mock)
      </button>
    </span>
  );
}

export function MockMarkPaid({ orderNumber }: { orderNumber: string }) {
  const [busy, start] = useTransition();
  return (
    <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockMarkPaidAction(orderNumber))}>
      {busy ? "Working…" : "Test site: payment reaches Deed (mock)"}
    </button>
  );
}

export function MockDecideCredit() {
  const [busy, start] = useTransition();
  return (
    <span className="chips">
      <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockDecideCreditAction(true))}>
        Test site: Deed grants credit (mock)
      </button>
      <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockDecideCreditAction(false))}>
        Test site: Deed declines (mock)
      </button>
    </span>
  );
}
