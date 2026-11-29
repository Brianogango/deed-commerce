"use client";

import { useEffect, useState } from "react";

function parts(endsAt: string, now: number) {
  const ms = Math.max(0, new Date(endsAt).getTime() - now);
  const mins = Math.floor(ms / 60_000);
  return [Math.floor(mins / 1440), Math.floor((mins % 1440) / 60), mins % 60].map((n) => String(n).padStart(2, "0"));
}

/** Deal countdown (A1.12): days : hours : minutes, ticking once a minute. */
export function Countdown({ endsAt, initialNow }: { endsAt: string; initialNow: number }) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [d, h, m] = parts(endsAt, now);
  return (
    <span className="countdown" aria-label={`Ends in ${Number(d)} days, ${Number(h)} hours and ${Number(m)} minutes`}>
      <span className="t-small t-muted" aria-hidden="true">
        Ends in
      </span>
      <b aria-hidden="true">{d}</b>
      <i aria-hidden="true">:</i>
      <b aria-hidden="true">{h}</b>
      <i aria-hidden="true">:</i>
      <b aria-hidden="true">{m}</b>
    </span>
  );
}
