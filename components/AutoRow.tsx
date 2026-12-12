"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useText } from "@/components/LangProvider";

/** Pixels a second: slow enough to read a price as it passes. */
const SPEED = 28;
/** After a swipe or a tap on the row, it waits this long before moving again. */
const RESUME_MS = 4000;
/** Fewer items than this and the row stays still: three products going round and round looks broken. */
const MIN_ITEMS = 4;

/**
 * A row of products that scrolls by itself, looping, and stays a normal scrolling row a shopper can swipe.
 * It moves when it has a few items (repeating them as often as the width needs), and stops while the pointer or keyboard focus is on it, while
 * it's off screen or the tab is hidden, when the shopper asked for reduced motion, and when the section's
 * pause button (`AutoRowsToggle`) is pressed. For the loop the items are drawn again after themselves; the copies are inert and
 * hidden from screen readers, so each product is read and tabbed to once.
 */
export function AutoRow({ id, reverse, label, children }: { id: string; reverse?: boolean; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // How many inert copies follow the items: enough that the loop never shows a gap, 0 when the row stays still.
  const [copies, setCopies] = useState(0);
  const loop = copies > 0;

  // A row moves when it has at least MIN_ITEMS items; a short one stays still rather than repeating itself.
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
    const group = el.closest<HTMLElement>("[data-auto-rows]");
    let pos = 0;
    let half = 0;
    let last = 0;
    let frame = 0;
    let held = false;
    let resumeAt = 0;
    let visible = false;
    // One loop is the distance from the first item to its copy (gaps and padding included).
    const measure = () => {
      const first = el.firstElementChild as HTMLElement | null;
      const copy = el.querySelector<HTMLElement>(".hm-line-copy > *");
      half = first && copy ? copy.offsetLeft - first.offsetLeft : 0;
    };
    measure();
    if (reverse) el.scrollLeft = pos = half;
    else pos = el.scrollLeft;

    const tick = (t: number) => {
      frame = requestAnimationFrame(tick);
      const dt = last ? Math.min(64, t - last) : 0;
      last = t;
      if (held || !visible || document.hidden || reduced.matches || group?.dataset.paused === "true" || t < resumeAt || half <= 0) return;
      // The shopper may have swiped since the last frame: carry on from where they left it.
      if (Math.abs(el.scrollLeft - pos) > 2) pos = el.scrollLeft;
      pos += ((reverse ? -1 : 1) * SPEED * dt) / 1000;
      if (pos >= half) pos -= half;
      if (pos <= 0) pos += half;
      el.scrollLeft = pos;
    };
    frame = requestAnimationFrame(tick);

    const hold = () => (held = true);
    const release = () => (held = false);
    const pauseAWhile = () => (resumeAt = performance.now() + RESUME_MS);
    const blur = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) held = false;
    };
    el.addEventListener("pointerenter", hold);
    el.addEventListener("pointerleave", release);
    el.addEventListener("focusin", hold);
    el.addEventListener("focusout", blur);
    el.addEventListener("touchstart", pauseAWhile, { passive: true });
    el.addEventListener("wheel", pauseAWhile, { passive: true });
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
    };
  }, [loop, reverse]);

  return (
    <div ref={ref} id={id} className="hm-line-track" role="list" aria-label={label} data-loop={loop ? "true" : undefined}>
      {children}
      {Array.from({ length: copies }, (_, i) => (
        <div key={i} className="hm-line-copy" aria-hidden="true" inert>
          {children}
        </div>
      ))}
    </div>
  );
}

/** One button that pauses and restarts every moving row in its section (WCAG 2.2.2). */
export function AutoRowsToggle({ pauseIcon, playIcon }: { pauseIcon: ReactNode; playIcon: ReactNode }) {
  const tx = useText({ en: { pause: "Pause the moving rows", play: "Play the moving rows" }, sw: { pause: "Simamisha safu zinazosonga", play: "Endelea na safu zinazosonga" } });
  const [paused, setPaused] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const toggle = () => {
    const next = !paused;
    setPaused(next);
    const group = ref.current?.closest<HTMLElement>("[data-auto-rows]");
    if (group) group.dataset.paused = String(next);
  };
  return (
    <button ref={ref} type="button" className="btn btn-icon btn-ring hm-lines-toggle" aria-pressed={paused} aria-label={paused ? tx.play : tx.pause} onClick={toggle}>
      {paused ? playIcon : pauseIcon}
    </button>
  );
}
