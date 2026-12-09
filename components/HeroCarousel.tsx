"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

/**
 * The home banner slideshow (A1.2). Slides are server-rendered; this only moves between them.
 * - Swipe on phones: the track is a native scroll-snap row, so no gesture code ships.
 * - Labelled tabs fill while each slide plays (6 s, a CSS animation); when the fill ends the
 *   next slide comes in. Hovering or focusing the carousel pauses the fill (CSS).
 * - Reduced motion: no autoplay and no sliding; slides change only when asked.
 * - Slides that aren't showing are inert, so keyboard and screen readers stay on the visible one.
 */
export function HeroCarousel({ slides, labels, t }: { slides: ReactNode[]; labels: string[]; t: { region: string; prev: string; next: string; slideOf: string } }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const reduced = useRef(false);
  const count = slides.length;

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = track.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setActive(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el || !count) return;
      const n = (i + count) % count;
      setActive(n);
      el.scrollTo({ left: n * el.clientWidth, behavior: reduced.current ? "auto" : "smooth" });
    },
    [count],
  );

  if (!count) return null;
  return (
    <section className="hero-carousel" aria-roledescription="carousel" aria-label={t.region}>
      <div className="hc-track" ref={track}>
        {slides.map((s, i) => (
          <div key={i} className="hc-slide" role="group" aria-roledescription="slide" aria-label={t.slideOf.replace("{i}", String(i + 1)).replace("{n}", String(count)).replace("{label}", labels[i] ?? "")} inert={i !== active}>
            {s}
          </div>
        ))}
      </div>
      {count > 1 ? (
        <>
          <div className="hc-arrows">
            <button type="button" className="btn btn-icon btn-ring" aria-label={t.prev} onClick={() => go(active - 1)}>
              ‹
            </button>
            <button type="button" className="btn btn-icon btn-ring" aria-label={t.next} onClick={() => go(active + 1)}>
              ›
            </button>
          </div>
          <div className="hc-tabs" role="tablist" aria-label={t.region}>
            {labels.map((label, i) => (
              <button key={i} type="button" role="tab" className={`hc-tab${i < active ? " is-done" : ""}`} aria-selected={i === active} onClick={() => go(i)}>
                <span className="hc-bar" aria-hidden="true">
                  <span key={i === active ? `on-${active}` : "off"} className="hc-fill" onAnimationEnd={i === active ? () => !reduced.current && go(active + 1) : undefined} />
                </span>
                <span className="hc-label">{label}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
