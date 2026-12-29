"use client";

import { useState, useTransition } from "react";

import { decideAction } from "@/app/b/portal-actions";

/** Approve / Ask / Decline (A4.3). The server checks the second factor, the step and segregation of duties. */
export function DecideButtons({ id, compact }: { id: string; compact?: boolean }) {
  const from = compact ? "/b" : "/b/approvals";
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  return (
    <span className="decide">
      {asking ? (
        <>
          <input className="decide-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Your question" aria-label="Question for the requester" />
          <button type="button" className="btn btn-outline btn-sm" disabled={busy || note.length < 3} aria-busy={busy} onClick={() => start(async () => setMsg(await decideAction(id, "ask", note, from)))}>
            Send
          </button>
        </>
      ) : (
        <>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} aria-busy={busy} onClick={() => start(async () => setMsg(await decideAction(id, "approve", undefined, from)))}>
            {busy ? "…" : "Approve"}
          </button>
          <button type="button" className="text-link link-plain" onClick={() => setAsking(true)}>
            Ask ›
          </button>
          {!compact ? (
            <button type="button" className="link-btn" disabled={busy} aria-busy={busy} onClick={() => start(async () => setMsg(await decideAction(id, "decline", undefined, from)))}>
              Decline
            </button>
          ) : null}
        </>
      )}
      {msg?.error ? <span className="t-small" style={{ color: "var(--error)" }}>{msg.error}</span> : null}
    </span>
  );
}
