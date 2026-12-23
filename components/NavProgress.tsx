"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Waits this long before showing, so pages that open at once don't flash a bar. */
const SHOW_AFTER_MS = 150;
/** A click whose page never comes (a link a script took over) doesn't leave the bar up. */
const GIVE_UP_MS = 10_000;

/**
 * A thin bar across the top while the next shop page loads. Product, category and search pages are
 * built from the ERP on request, so a slow reply used to look like the click did nothing.
 * Kept out of loading.tsx on purpose: that would send each page's start before it knew whether the
 * product exists, so a missing product would answer 200 instead of 404 to search engines.
 */
export function NavProgress({ label }: { label: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [loading, setLoading] = useState(false);
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  // The page changed: the load is over.
  useEffect(() => {
    clear();
    setLoading(false);
  }, [pathname, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      const to = new URL(a.href, location.href);
      if (to.origin !== location.origin) return;
      // Same page, or only a jump within it: nothing loads.
      if (to.pathname === location.pathname && to.search === location.search) return;
      clear();
      timers.current.push(
        window.setTimeout(() => setLoading(true), SHOW_AFTER_MS),
        window.setTimeout(() => setLoading(false), GIVE_UP_MS),
      );
    };
    // Back from another site restores the old page as it was, bar and all.
    const onShow = () => {
      clear();
      setLoading(false);
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", onShow);
    return () => {
      clear();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  if (!loading) return null;
  return (
    <div className="nav-progress" role="status">
      <span className="nav-progress-bar" aria-hidden="true" />
      <span className="visually-hidden">{label}</span>
    </div>
  );
}
