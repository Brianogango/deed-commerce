"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/** How long each set of four stays up, as on shop.deed.africa's "Trending now". */
const ROTATE_MS = 10_000;
/** The outgoing set fades out for this long before the next set rises in (matches .is-leaving in globals.css). */
const LEAVE_MS = 260;

/**
 * "Trending now": four product cards at a time (two by two on a phone), turning to the next four
 * every ten seconds. The current set fades out, then the new cards rise and fade in one after another.
 *
 * It never moves under the shopper: it waits while the pointer or keyboard focus is in it, while it
 * is off screen or the tab is hidden, and not at all for people who ask for less motion.
 */
export function TrendingRotator({ pages, labelledBy }: { pages: ReactNode[][]; labelledBy: string }) {
  const [page, setPage] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false); // pointer or focus inside
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const count = pages.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting && document.visibilityState === "visible"), { threshold: 0.25 });
    io.observe(el);
    const onVis = () => setVisible(document.visibilityState === "visible" && el.getBoundingClientRect().bottom > 0);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const running = count > 1 && !held && visible && !reduced;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setLeaving(true), ROTATE_MS - LEAVE_MS);
    return () => clearTimeout(t);
  }, [running, page]);

  // Swap once the outgoing set has faded. If the shopper reaches in meanwhile, the swap still lands
  // (the fade has started), and the new set then waits for them.
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => {
      setPage((p) => (p + 1) % count);
      setLeaving(false);
    }, LEAVE_MS);
    return () => clearTimeout(t);
  }, [leaving, count]);

  const onBlur = useCallback((e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
  }, []);

  if (!count) return null;
  return (
    <div
      ref={root}
      className="trending"
      role="group"
      aria-roledescription="carousel"
      aria-labelledby={labelledBy}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={onBlur}
    >
      {/* The key restarts the entrance animation for each new set. */}
      <div key={page} className={`trending-grid${leaving ? " is-leaving" : ""}`}>
        {pages[page]}
      </div>
    </div>
  );
}
