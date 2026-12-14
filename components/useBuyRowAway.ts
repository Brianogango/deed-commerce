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
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setAway(!e!.isIntersecting && e!.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return away;
}
