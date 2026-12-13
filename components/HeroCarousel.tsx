"use client";

import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * The home banner slideshow (A1.2). Slides are server-rendered; this only moves between them.
 * - Swipe on phones: the track is a native scroll-snap row, so no gesture code ships.
 * - A dot per slide below (the showing one stretches), a 01 / 04 counter and the arrows.
 * - Slides change only when the shopper swipes, taps a dot or an arrow: no autoplay, so nobody misses a slide
 *   or loses one they were reading. Reduced motion: no smooth sliding either.
 * - Slides that aren't showing are inert, so keyboard and screen readers stay on the visible one.
 */
export function HeroCarousel({
  slides,
  labels,
  t,
  icons,
}: {
  slides: ReactNode[];
  labels: string[];
  t: { region: string; prev: string; next: string; slideOf: string; pause: string; play: string };
  icons: { prev: ReactNode; next: ReactNode; pause: ReactNode; play: ReactNode };
}) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [reduced, setReduced] = useState(false);
  const id = useId();
  const count = slides.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    const el = track.current;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => el && setActive(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
    };
    el?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      mq.removeEventListener("change", onChange);
      el?.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el || !count) return;
      const n = (i + count) % count;
      setActive(n);
      el.scrollTo({ left: n * el.clientWidth, behavior: reduced ? "auto" : "smooth" });
    },
    [count, reduced],
  );

  if (!count) return null;
  return (
    <section className="hero-carousel is-paused" aria-roledescription="carousel" aria-label={t.region}>
      <div className="hc-track" ref={track}>
        {slides.map((s, i) => (
          <div
            key={i}
            id={`${id}-${i}`}
            className="hc-slide"
            role="group"
            aria-roledescription="slide"
            aria-label={t.slideOf.replace("{i}", String(i + 1)).replace("{n}", String(count)).replace("{label}", labels[i] ?? "")}
            inert={i !== active}
          >
            {s}
          </div>
        ))}
      </div>
      {count > 1 ? (
        <>
          <div className="hc-controls">
            <div className="hc-tabs">
              {labels.map((label, i) => (
                <button
                  key={i}
                  type="button"
                  className={`hc-tab${i < active ? " is-done" : ""}`}
                  aria-controls={`${id}-${i}`}
                  aria-current={i === active ? "true" : undefined}
                  onClick={() => go(i)}
                >
                  <span className="hc-bar" aria-hidden="true">
                    <span className="hc-fill" />
                  </span>
                  <span className="hc-label">{label}</span>
                </button>
              ))}
            </div>
            <div className="hc-arrows">
              <span className="hc-count" aria-hidden="true">
                <strong>{String(active + 1).padStart(2, "0")}</strong> / {String(count).padStart(2, "0")}
              </span>
              <button type="button" className="btn btn-icon btn-ring" aria-label={t.prev} onClick={() => go(active - 1)}>
                {icons.prev}
              </button>
              <button type="button" className="btn btn-icon btn-ring" aria-label={t.next} onClick={() => go(active + 1)}>
                {icons.next}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
