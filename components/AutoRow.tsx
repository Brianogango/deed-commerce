"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useText } from "@/components/LangProvider";

/** The row moves one card at a time: a card's worth of movement takes STEP_MS, then it rests STEP_EVERY_MS. */
const STEP_MS = 700;
const STEP_EVERY_MS = 3500;
/** After a swipe, a wheel or an arrow press, a row waits this long before moving again. */
const RESUME_MS = 5000;
/** Fewer items than this and the row stays still: three products going round and round looks broken. */
const MIN_ITEMS = 4;
/** Set on <html> while the shopper has paused the moving rows; every row and pause button follows it. */
const PAUSED_ATTR = "shelvesPaused";
const PAUSE_EVENT = "deed:shelves-paused";

/**
 * A home-page product row (a `.shelf` of product cards) that moves by itself a card at a time, looping, and stays a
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
    // A step is one card and its gap: the row moves a card at a time and rests with a whole card at
    // its left edge, so a shopper never sees the first card cut in half ("P EliteBook 845 G8").
    const stepOf = () => {
      const [a, b] = el.children as unknown as HTMLElement[];
      return a && b ? b.offsetLeft - a.offsetLeft : 0;
    };
    if (reverse) el.scrollLeft = pos = period;
    else pos = el.scrollLeft;
    let from = pos;
    let to = pos;
    let moveStart = 0;
    let nextMove = 0;

    const tick = (t: number) => {
      frame = requestAnimationFrame(tick);
      if (!nextMove) nextMove = t + STEP_EVERY_MS;
      // A move under way always finishes, so the row never stops with a card cut in half.
      const stopped = held || !visible || document.hidden || reduced.matches || root.dataset[PAUSED_ATTR] === "true" || t < resumeAt || period <= 0;
      if (stopped && !moveStart) {
        nextMove = Math.max(nextMove, t + STEP_EVERY_MS);
        return;
      }
      if (!moveStart) {
        if (t < nextMove) return;
        const step = stepOf();
        if (step <= 0) return;
        // The shopper may have swiped: start from the nearest card edge to where the row is now.
        pos = Math.round(el.scrollLeft / step) * step;
        if (reverse && pos <= 0) pos += period;
        if (!reverse && pos >= period) pos -= period;
        el.scrollLeft = pos;
        from = pos;
        to = pos + (reverse ? -step : step);
        moveStart = t;
      }
      const k = Math.min(1, (t - moveStart) / STEP_MS);
      const eased = 1 - Math.pow(1 - k, 3);
      pos = from + (to - from) * eased;
      el.scrollLeft = pos;
      if (k >= 1) {
        moveStart = 0;
        nextMove = t + STEP_EVERY_MS;
        // The copies match the originals, so a whole loop later is the same picture: jump back unseen.
        if (pos >= period) el.scrollLeft = pos = pos - period;
        if (pos <= 0) el.scrollLeft = pos = pos + period;
      }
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
    // Card widths can settle after the first paint (fonts, the grid): measure again and put a whole card back
    // at the left edge, so a row never starts with its first card cut off.
    const ro = new ResizeObserver(() => {
      measure();
      if (moveStart) return;
      const step = stepOf();
      if (step > 0) el.scrollLeft = pos = Math.round(el.scrollLeft / step) * step;
    });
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
