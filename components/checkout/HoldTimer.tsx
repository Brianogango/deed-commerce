"use client";

import { useEffect, useState } from "react";

/**
 * "Held for you · 14:32" on the card page: how long the items stay held while
 * the customer pays. When it runs out the hold has ended and nothing will be
 * charged; the status page explains what to do next.
 */
export function HoldTimer({ until }: { until: string }) {
  const end = Date.parse(until);
  const [left, setLeft] = useState(() => Math.max(0, end - Date.now()));
  useEffect(() => {
    const id = window.setInterval(() => setLeft(Math.max(0, end - Date.now())), 1000);
    return () => window.clearInterval(id);
  }, [end]);
  if (!Number.isFinite(end)) return null;
  if (left <= 0) return <span className="card-pay__hold is-over">Hold ended · start again from your cart</span>;
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  // Read out once a minute, not every second.
  return (
    <span className="card-pay__hold" aria-label={`Items held for you for ${m} more minute${m === 1 ? "" : "s"}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      Held for you · <span className="card-pay__hold-time">{m}:{String(s).padStart(2, "0")}</span>
    </span>
  );
}
