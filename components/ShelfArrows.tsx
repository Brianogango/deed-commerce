"use client";

import type { ReactNode } from "react";

/** Previous / next buttons beside a shelf heading (A1.2). Shelves also scroll and swipe natively. */
export function ShelfArrows({ target, prevIcon, nextIcon }: { target: string; prevIcon: ReactNode; nextIcon: ReactNode }) {
  const move = (dir: number) => {
    const el = document.getElementById(target);
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: reduced ? "auto" : "smooth" });
  };
  return (
    <span className="shelf-arrows">
      <button type="button" className="btn btn-icon btn-ring" aria-label="Scroll back" aria-controls={target} onClick={() => move(-1)}>
        {prevIcon}
      </button>
      <button type="button" className="btn btn-icon btn-ring" aria-label="Scroll forward" aria-controls={target} onClick={() => move(1)}>
        {nextIcon}
      </button>
    </span>
  );
}
