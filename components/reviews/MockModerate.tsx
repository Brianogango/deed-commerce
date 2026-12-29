"use client";

import { useTransition } from "react";

import { mockModerateAction } from "@/app/[lang]/account/reviews/actions";

/** Test sites only: stands in for the ERP's moderation queue. */
export function MockModerate({ id }: { id: string }) {
  const [busy, start] = useTransition();
  return (
    <span className="chips">
      <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockModerateAction(id, "publish"))}>
        Moderator: publish
      </button>
      <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockModerateAction(id, "reject"))}>
        Reject
      </button>
    </span>
  );
}
