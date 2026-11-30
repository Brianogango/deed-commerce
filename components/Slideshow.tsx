"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useText } from "@/components/LangProvider";

const SLIDE_MS = 6000;

/**
 * Banner slideshow (A1.2): labelled tabs fill while each slide plays (6 s);
 * it pauses on hover or focus, swipes on phones (native scroll snap, so it
 * follows the finger 1:1), and stays put for reduced motion.
 */
export function Slideshow({ slides, labels, prevIcon, nextIcon }: { slides: ReactNode[]; labels: string[]; prevIcon: ReactNode; nextIcon: ReactNode }) {
  const tx = useText({ en: { region: "Highlights", of: "{i} of {n}", prev: "Previous slide", next: "Next slide", choose: "Choose a slide" }, sw: { region: "Mambo muhimu", of: "{i} kati ya {n}", prev: "Slaidi iliyotangulia", next: "Slaidi inayofuata", choose: "Chagua slaidi" } });
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const count = slides.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const go = useCallback(
    (i: number) => {
      const track = trackRef.current;
      if (!track) return;
      const next = (i + count) % count;
      track.scrollTo({ left: next * track.clientWidth, behavior: reduced ? "auto" : "smooth" });
      setIndex(next);
    },
    [count, reduced],
  );

  // Keep the active tab in step with swipes.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      clearTimeout(t);
      t = setTimeout(() => setIndex(Math.round(track.scrollLeft / track.clientWidth)), 80);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (paused || reduced || count < 2) return;
    const t = setTimeout(() => go(index + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, paused, reduced, count, go]);

  return (
    <section
      className="slideshow"
      aria-roledescription="carousel"
      aria-label={tx.region}
      onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setPaused(false);
      }}
    >
      <div className="slides-viewport">
        <div className="slides" ref={trackRef}>
          {slides.map((s, i) => (
            <div
              key={i}
              className="slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${tx.of.replace("{i}", String(i + 1)).replace("{n}", String(count))}: ${labels[i]}`}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              {s}
            </div>
          ))}
        </div>
        {count > 1 ? (
          <div className="slide-arrows">
            <button type="button" className="btn btn-icon" aria-label={tx.prev} onClick={() => go(index - 1)}>
              {prevIcon}
            </button>
            <button type="button" className="btn btn-icon" aria-label={tx.next} onClick={() => go(index + 1)}>
              {nextIcon}
            </button>
          </div>
        ) : null}
      </div>
      {count > 1 ? (
        <div className="slide-tabs" role="tablist" aria-label={tx.choose}>
          {labels.map((label, i) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={i === index}
              className="slide-tab"
              onClick={() => go(i)}
            >
              <span className="slide-tab-bar">
                <span
                  key={`${i}-${index}-${paused}`}
                  className="slide-tab-fill"
                  style={{
                    animationDuration: `${SLIDE_MS}ms`,
                    animationPlayState: paused ? "paused" : "running",
                    transform: i < index || (i === index && reduced) ? "scaleX(1)" : undefined,
                  }}
                  data-active={i === index && !reduced ? "" : undefined}
                />
              </span>
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
