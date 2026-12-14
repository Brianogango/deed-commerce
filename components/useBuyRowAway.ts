"use client";

import { type RefObject, useEffect, useState } from "react";

/**
 * True once the buy row has scrolled up past the top of the screen. Until then the shopper is still
 * on the way to the buy box (photos, key features), so the bar stays out of the way of the gallery.
 */
export function useBuyRowAway(ref: RefObject<HTMLElement | null>): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A scroll check, not an IntersectionObserver: a fast jump (a flick, End, a link down the page) goes from
    // "below the screen" to "above the screen" without ever crossing it, and an observer never fires for that.
    let frame = 0;
    const check = () => {
      frame = 0;
      setAway(el.getBoundingClientRect().bottom < 0);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [ref]);
  return away;
}
