"use client";

import { type ReactNode, useEffect, useState } from "react";

import { COMPARE_KEY, MAX_COMPARE, readIds, writeIds } from "./compare-store";

/** Add to compare (A1.10): up to four products, side by side. */
export function CompareToggle({ productId, icon }: { productId: string; icon: ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setIds(readIds(COMPARE_KEY));
    sync();
    window.addEventListener("deed:ids", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("deed:ids", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const on = ids.includes(productId);
  const full = !on && ids.length >= MAX_COMPARE;
  return (
    <button
      type="button"
      className="text-link link-plain save-link"
      aria-pressed={on}
      disabled={full}
      title={full ? "You can compare up to four" : undefined}
      onClick={() => writeIds(COMPARE_KEY, on ? ids.filter((x) => x !== productId) : [...ids, productId])}
    >
      {icon} {on ? "In compare" : full ? "Compare full (4)" : "Compare"} ›
    </button>
  );
}
