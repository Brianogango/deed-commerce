"use client";

import { useTransition } from "react";

import { mockApproveOrgAction } from "@/app/b/portal-actions";

export function MockApproveOrg() {
  const [busy, start] = useTransition();
  return (
    <button type="button" className="chip chip-sm" disabled={busy} onClick={() => start(() => mockApproveOrgAction())}>
      {busy ? "Approving…" : "Test site: Deed approves this organisation (mock)"}
    </button>
  );
}
