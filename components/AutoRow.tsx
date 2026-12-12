"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useText } from "@/components/LangProvider";

/** Pixels a second: slow enough to read a card as it passes. */
const SPEED = 30;
/** After a swipe, a wheel or an arrow press, a row waits this long before moving again. */
const RESUME_MS = 5000;
/** Fewer items than this and the row stays still: three products going round and round looks broken. */
const MIN_ITEMS = 4;
/** Set on <html> while the shopper has paused the moving rows; every row and pause button follows it. */
const PAUSED_ATTR = "shelvesPaused";
const PAUSE_EVENT = "deed:shelves-paused";

/**
 * A home-page product row (a `.shelf` of product cards) that moves by itself, looping, and stays a
 * normal row a shopper can swipe or move with the arrows. It moves only when it has a few cards
 * (drawing them again after themselves as often as the width needs; the copies are inert and hidden
 * from screen readers, so each product is read and tabbed to once). It stops while the pointer or
 * keyboard focus is on it, for a few seconds after a swipe or arrow press, while it's off screen or
 * the tab is hidden, when the shopper asked for reduced motion, and while `ShelfPause` is pressed.
 */
export function AutoRow({ id, className, reverse, children }: { id: string; className: string; reverse?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [copies, setCopies] = useState(0);
  const loop = copies > 0;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      if (el.dataset.loop) return;
      const items = [...el.children] as HTMLElement[];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last || items.length < MIN_ITEMS) return;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const period = last.offsetLeft + last.offsetWidth + gap - first.offsetLeft;
      if (period > 0) setCopies(Math.max(1, Math.ceil(el.clientWidth / period)));
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !loop) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    let pos = 0;
    let period = 0;
    let last = 0;
    let frame = 0;
    let held = false;
    let resumeAt = 0;
    let visible = false;
    // One loop is the distance from the first card to its first copy.
    const measure = () => {
      const first = el.firstElementChild as HTMLElement | null;
      const copy = el.querySelector<HTMLElement>(".auto-row-copy > *");
      period = first && copy ? copy.offsetLeft - first.offsetLeft : 0;
    };
    measure();
    if (reverse) el.scrollLeft = pos = period;
    else pos = el.scrollLeft;

    const tick = (t: number) => {
      frame = requestAnimationFrame(tick);
      const dt = last ? Math.min(64, t - last) : 0;
      last = t;
      if (held || !visible || document.hidden || reduced.matches || root.dataset[PAUSED_ATTR] === "true" || t < resumeAt || period <= 0) return;
      // The shopper may have swiped or pressed an arrow since the last frame: carry on from there.
      if (Math.abs(el.scrollLeft - pos) > 2) pos = el.scrollLeft;
      pos += ((reverse ? -1 : 1) * SPEED * dt) / 1000;
      if (pos >= period) pos -= period;
      if (pos <= 0) pos += period;
      el.scrollLeft = pos;
    };
    frame = requestAnimationFrame(tick);

    const hold = () => (held = true);
    const release = () => (held = false);
    const pauseAWhile = () => (resumeAt = performance.now() + RESUME_MS);
    const blur = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) held = false;
    };
    // The shelf's arrows (ShelfArrows) control this row: pressing one gives the shopper time to look.
    const arrows = document.querySelectorAll(`[aria-controls="${id}"]`);
    el.addEventListener("pointerenter", hold);
    el.addEventListener("pointerleave", release);
    el.addEventListener("focusin", hold);
    el.addEventListener("focusout", blur);
    el.addEventListener("touchstart", pauseAWhile, { passive: true });
    el.addEventListener("wheel", pauseAWhile, { passive: true });
    arrows.forEach((a) => a.addEventListener("click", pauseAWhile));
    const io = new IntersectionObserver(([e]) => (visible = Boolean(e?.isIntersecting)));
    io.observe(el);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      el.removeEventListener("pointerenter", hold);
      el.removeEventListener("pointerleave", release);
      el.removeEventListener("focusin", hold);
      el.removeEventListener("focusout", blur);
      el.removeEventListener("touchstart", pauseAWhile);
      el.removeEventListener("wheel", pauseAWhile);
      arrows.forEach((a) => a.removeEventListener("click", pauseAWhile));
    };
  }, [loop, reverse, id]);

  return (
    <div ref={ref} id={id} className={className} data-loop={loop ? "true" : undefined}>
      {children}
      {Array.from({ length: copies }, (_, i) => (
        <div key={i} className="auto-row-copy" aria-hidden="true" inert>
          {children}
        </div>
      ))}
    </div>
  );
}

/** Pauses and restarts every moving row on the page (WCAG 2.2.2); each shelf shows one, and they stay in step. */
export function ShelfPause({ pauseIcon, playIcon }: { pauseIcon: ReactNode; playIcon: ReactNode }) {
  const tx = useText({ en: { pause: "Pause the moving rows", play: "Play the moving rows" }, sw: { pause: "Simamisha safu zinazosonga", play: "Endelea na safu zinazosonga" } });
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const sync = () => setPaused(document.documentElement.dataset[PAUSED_ATTR] === "true");
    sync();
    window.addEventListener(PAUSE_EVENT, sync);
    return () => window.removeEventListener(PAUSE_EVENT, sync);
  }, []);
  const toggle = () => {
    document.documentElement.dataset[PAUSED_ATTR] = String(!paused);
    window.dispatchEvent(new Event(PAUSE_EVENT));
  };
  return (
    <button type="button" className="btn btn-icon btn-ring shelf-pause" aria-pressed={paused} aria-label={paused ? tx.play : tx.pause} onClick={toggle}>
      {paused ? playIcon : pauseIcon}
    </button>
  );
}
