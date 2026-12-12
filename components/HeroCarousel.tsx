"use client";

import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * The home banner slideshow (A1.2). Slides are server-rendered; this only moves between them.
 * - Swipe on phones: the track is a native scroll-snap row, so no gesture code ships.
 * - Labelled pills below (with the arrows at the end of the row) fill while each slide plays (6 s, a CSS animation); when the fill
 *   ends the next slide comes in. Hovering or focusing the carousel pauses the fill (CSS), and
 *   a pause button stops it for good: phones can't hover (WCAG 2.2.2).
 * - Reduced motion: no autoplay and no sliding; slides change only when asked.
 * - Slides that aren't showing are inert, so keyboard and screen readers stay on the visible one.
 */
export function HeroCarousel({
  slides,
  labels,
  thumbs,
  subs,
  t,
  icons,
}: {
  slides: ReactNode[];
  labels: string[];
  /** A small picture for each slide's tab (its product, poster or an icon). */
  thumbs?: ReactNode[];
  /** A short second line for each tab, e.g. the product's price. */
  subs?: (string | undefined)[];
  t: { region: string; prev: string; next: string; slideOf: string; pause: string; play: string };
  icons: { prev: ReactNode; next: ReactNode; pause: ReactNode; play: ReactNode };
}) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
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
  const stopped = paused || reduced;
  return (
    <section className={`hero-carousel${stopped ? " is-paused" : ""}`} aria-roledescription="carousel" aria-label={t.region}>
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
            {reduced ? null : (
              <button type="button" className="hc-pause" aria-label={paused ? t.play : t.pause} onClick={() => setPaused(!paused)}>
                {paused ? icons.play : icons.pause}
              </button>
            )}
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
                    <span key={i === active ? `on-${active}` : "off"} className="hc-fill" onAnimationEnd={i === active && !stopped ? () => go(active + 1) : undefined} />
                  </span>
                  {thumbs?.[i] ? (
                    <span className="hc-thumb" aria-hidden="true">
                      {thumbs[i]}
                    </span>
                  ) : null}
                  <span className="hc-tab-text">
                    <span className="hc-label">{label}</span>
                    {subs?.[i] ? <span className="hc-sub">{subs[i]}</span> : null}
                  </span>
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
