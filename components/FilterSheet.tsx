"use client";

import Link from "@/components/StoreLink";
import { type ReactNode, useEffect, useState } from "react";

/**
 * Filter sheet on phones (A1.5): filtering without losing the results. Each
 * filter is a link, so the URL stays shareable; the sheet stays open while the
 * page refreshes behind it and the button shows the live result count.
 */
export function FilterSheet({ label, count, noun, clearHref, icon, closeIcon, children, t }: { label: string; count: number; noun: string; clearHref: string; icon: ReactNode; closeIcon: ReactNode; children: ReactNode; t?: { title: string; clearAll: string; close: string; clear: string; none: string; show: string; showOne: string } }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button type="button" className="chip filter-sheet-btn" aria-expanded={open} onClick={() => setOpen(true)}>
        {icon} {label}
      </button>
      {open ? (
        <>
          <div className="drawer-scrim" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t?.title ?? "Filters"}>
            <div className="sheet-head">
              <h2 className="t-h2">{t?.title ?? "Filters"}</h2>
              <Link href={clearHref} scroll={false} className="t-small">
                {t?.clearAll ?? "Clear all"}
              </Link>
              <button type="button" className="btn btn-icon" aria-label={t?.close ?? "Close filters"} onClick={() => setOpen(false)}>
                {closeIcon}
              </button>
            </div>
            <div className="sheet-body">{children}</div>
            <div className="sheet-foot">
              <Link href={clearHref} scroll={false} className="text-link">
                {t?.clear ?? "Clear ›"}
              </Link>
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => setOpen(false)} disabled={count === 0}>
                {t && noun === "results" ? (count === 0 ? t.none : count === 1 ? t.showOne : t.show.replace("{n}", String(count))) : count === 0 ? `No ${noun} match` : `Show ${count} ${count === 1 ? noun.replace(/s$/, "") : noun}`}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
