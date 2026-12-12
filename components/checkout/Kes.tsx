"use client";

import { useEffect, useRef, useState } from "react";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/**
 * An amount in KES that counts to its new value when it changes (a quantity
 * went up, an item was added), so the eye follows the total. Screen readers get
 * the final amount only; reduced motion shows it at once.
 */
export function Kes({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const [bump, setBump] = useState(0);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value) return;
    setBump((n) => n + 1);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const t0 = performance.now();
    const ms = 520;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span className={`kes${bump ? " kes-bump" : ""}${className ? ` ${className}` : ""}`} key={bump}>
      <span aria-hidden="true">KES {KES.format(shown)}</span>
      <span className="visually-hidden">KES {KES.format(value)}</span>
    </span>
  );
}
