"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { IDLE_MINUTES, PING_EVERY_MS, countdownWords, idleView } from "@/lib/business/idle";

/**
 * Keeps a Deed Business session alive while the person is using the site, warns two minutes
 * before it runs out, and sends them to sign in when it has (lib/business/idle.ts has the rules;
 * the server enforces them, this only follows).
 *
 *  - A key, a click, a tap or a scroll tells the server "still here", at most once a minute.
 *  - The deadline is shared between this browser's tabs, so working in one tab keeps the others in.
 *  - The clock is the wall clock: a laptop that slept past the deadline is signed out on waking.
 */

type Status = { signedIn: false } | { signedIn: true; secondsLeft: number; hardLimit: boolean };
const KEY = "deed:biz:deadline";

async function ask(active: boolean): Promise<Status | null> {
  try {
    const res = await fetch("/api/portal/activity", { method: active ? "POST" : "GET", cache: "no-store" });
    return res.ok ? ((await res.json()) as Status) : null;
  } catch {
    return null; // offline: keep what we know and try again at the next activity
  }
}

export function IdleGuard({ onSignedOut }: { onSignedOut: () => void }) {
  // The deadline on this device's clock, and whether it is the 12-hour limit (activity cannot move that).
  const deadline = useRef<number | null>(null);
  const hard = useRef(false);
  const lastPing = useRef(0);
  const leaving = useRef(false);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const take = useCallback((s: Status | null) => {
    if (!s) return;
    if (!s.signedIn) {
      if (leaving.current) return;
      leaving.current = true;
      try { localStorage.removeItem(KEY); } catch { /* blocked */ }
      onSignedOut();
      // In the portal there is nothing left to show; on a store page the header just goes back to "For business".
      const path = window.location.pathname;
      const inPortal = path === "/b" || (path.startsWith("/b/") && !/^\/b\/(sign-in|register|forgot|reset|invite|security)/.test(path));
      if (inPortal) window.location.assign(`/b/sign-in?reason=idle&next=${encodeURIComponent(path + window.location.search)}`);
      return;
    }
    deadline.current = Date.now() + s.secondsLeft * 1000;
    hard.current = s.hardLimit;
    try { localStorage.setItem(KEY, JSON.stringify({ at: deadline.current, hard: s.hardLimit })); } catch { /* blocked */ }
  }, [onSignedOut]);

  const ping = useCallback(async (force = false) => {
    const now = Date.now();
    // Once a minute in normal use; at once when answering the warning (but not twice for the same click).
    if (now - lastPing.current < (force ? 2000 : PING_EVERY_MS)) return;
    lastPing.current = now;
    take(await ask(true));
  }, [take]);

  useEffect(() => {
    let stopped = false;
    // Start from the server's answer without extending: opening a page is counted by the click that led to it.
    void ask(false).then((s) => { if (!stopped) take(s); });

    const onActivity = () => {
      // Inside the warning, any sign of life answers it at once rather than waiting out the minute.
      const d = deadline.current;
      const warning = d != null && idleView(d, Date.now()).warn && !hard.current;
      void ping(warning);
    };
    const events: Array<keyof DocumentEventMap> = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((e) => document.addEventListener(e, onActivity, { passive: true, capture: true }));

    // Another tab moved the deadline (or signed out).
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      try {
        const v = e.newValue ? (JSON.parse(e.newValue) as { at: number; hard: boolean }) : null;
        if (v && typeof v.at === "number") { deadline.current = v.at; hard.current = Boolean(v.hard); }
        else void ask(false).then(take);
      } catch { /* ignore */ }
    };
    window.addEventListener("storage", onStorage);

    const tick = () => {
      const d = deadline.current;
      if (d == null || leaving.current) return;
      const view = idleView(d, Date.now());
      setLeft(view.warn ? view.secondsLeft : null);
      // Past the deadline on this clock: the server has the last word (another device may have been active).
      if (view.out) void ask(false).then(take);
    };
    const timer = window.setInterval(tick, 1000);
    // Timers stop while a laptop sleeps or a phone tab is in the background: check the moment it is back.
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);

    return () => {
      stopped = true;
      events.forEach((e) => document.removeEventListener(e, onActivity, { capture: true }));
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.clearInterval(timer);
    };
  }, [ping, take]);

  if (left == null) return null;
  return (
    <div className="biz-idle" role="alertdialog" aria-labelledby="biz-idle-title" aria-describedby="biz-idle-text">
      <p id="biz-idle-title" className="biz-idle__title">{hard.current ? "Your session is ending" : "Still there?"}</p>
      <p id="biz-idle-text" className="biz-idle__text" aria-live="polite">
        {hard.current
          ? `You have been signed in for 12 hours. Deed Business will sign you out in ${countdownWords(left)}: finish what you are doing, then sign in again.`
          : `Deed Business signs you out after ${IDLE_MINUTES} minutes without activity. You will be signed out in ${countdownWords(left)}.`}
      </p>
      {!hard.current && (
        <button type="button" className="btn btn-primary biz-idle__stay" disabled={busy} onClick={async () => { setBusy(true); await ping(true); setBusy(false); }}>
          {busy ? "Keeping you in…" : "Stay signed in"}
        </button>
      )}
    </div>
  );
}
