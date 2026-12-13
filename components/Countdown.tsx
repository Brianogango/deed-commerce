"use client";

import { useEffect, useState } from "react";

function parts(endsAt: string, now: number) {
  const ms = Math.max(0, new Date(endsAt).getTime() - now);
  const mins = Math.floor(ms / 60_000);
  return [Math.floor(mins / 1440), Math.floor((mins % 1440) / 60), mins % 60].map((n) => String(n).padStart(2, "0"));
}

/** Deal countdown (A1.12): days : hours : minutes, ticking once a minute. */
export function Countdown({ endsAt, initialNow, label = "Ends in", aria = "Ends in {d} days, {h} hours and {m} minutes" }: { endsAt: string; initialNow: number; label?: string; aria?: string }) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [d, h, m] = parts(endsAt, now);
  return (
    <span className="countdown">
      <span className="visually-hidden">{aria.replace("{d}", String(Number(d))).replace("{h}", String(Number(h))).replace("{m}", String(Number(m)))}</span>
      <span className="t-small t-muted" aria-hidden="true">
        {label}
      </span>
      <b aria-hidden="true">{d}</b>
      <i aria-hidden="true">:</i>
      <b aria-hidden="true">{h}</b>
      <i aria-hidden="true">:</i>
      <b aria-hidden="true">{m}</b>
    </span>
  );
}
