"use client";

import { type RefObject, useEffect, useState } from "react";

/**
 * True while the buy row is below the screen: the page opens with the buy box out of view on a
 * laptop screen, so the bar carries the price and buttons until the shopper scrolls to it.
 */
export function useBuyRowAway(ref: RefObject<HTMLElement | null>): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setAway(!e!.isIntersecting && e!.boundingClientRect.top > 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return away;
}
