"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useText } from "@/components/LangProvider";

/** How long each set of four stays up, as on shop.deed.africa's "Trending now". */
const ROTATE_MS = 10_000;

/**
 * "Trending now": four product cards at a time (two by two on a phone), turning to the next four
 * every ten seconds. The new cards rise and fade in one after another.
 *
 * It never moves under the shopper: it waits while the pointer or keyboard focus is in it, while it
 * is off screen or the tab is hidden, and not at all for people who ask for less motion. A pause
 * button and one dot per set let anyone stop it or go to a set (WCAG 2.2.2).
 */
export function TrendingRotator({ pages, labelledBy }: { pages: ReactNode[][]; labelledBy: string }) {
  const tx = useText({
    en: { pause: "Pause the trending products", play: "Play the trending products", set: (n: number, of: number) => `Show set ${n} of ${of}` },
    sw: { pause: "Simamisha bidhaa zinazovuma", play: "Endesha bidhaa zinazovuma", set: (n: number, of: number) => `Onyesha seti ${n} kati ya ${of}` },
  });
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);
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

  const running = count > 1 && !paused && !held && visible && !reduced;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setPage((p) => (p + 1) % count), ROTATE_MS);
    return () => clearTimeout(t);
  }, [running, page, count]);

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
      <div key={page} className="trending-grid" aria-live={running ? "off" : "polite"}>
        {pages[page]}
      </div>
      {count > 1 ? (
        <div className="trending-controls">
          <button type="button" className="trending-toggle" aria-label={paused ? tx.play : tx.pause} aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
            {paused ? (
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" /></svg>
            ) : (
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5h2v9H5zM9 3.5h2v9H9z" fill="currentColor" /></svg>
            )}
          </button>
          <span className="trending-dots">
            {pages.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`trending-dot${i === page ? " is-on" : ""}`}
                aria-label={tx.set(i + 1, count)}
                aria-current={i === page ? "true" : undefined}
                onClick={() => setPage(i)}
              >
                {/* While it runs, the current dot fills over the ten seconds, in step with the timer, so people see when the next set comes. */}
                {i === page && running ? <span className="trending-dot-fill" style={{ animationDuration: `${ROTATE_MS}ms` }} /> : null}
              </button>
            ))}
          </span>
        </div>
      ) : null}
    </div>
  );
}
