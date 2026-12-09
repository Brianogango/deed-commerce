"use client";

import { useEffect } from "react";

/**
 * Small page-wide behaviour (§14.5), one listener each, no render:
 * - Back to top: shown once the page has scrolled a couple of screens; the
 *   link works without this script (it jumps to #top), this makes it glide.
 * - "Copy link" on product pages: copies the address and says so in place.
 *
 * Buttons no longer lean toward the pointer: motion here only answers what
 * the person did (press, open, add to cart), so buttons stay where they are.
 */
export function ChromeMotion() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.classList.toggle("is-scrolled", window.scrollY > window.innerHeight * 1.5);
      });
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      // "Copy link" on product pages: copy this page's address and say so in place.
      const copy = target?.closest?.<HTMLElement>("[data-copy-link]");
      if (copy) {
        navigator.clipboard?.writeText(window.location.href).then(() => {
          const label = copy.lastChild;
          if (!label || label.nodeType !== Node.TEXT_NODE) return;
          const before = label.textContent;
          label.textContent = ` ${copy.dataset.copied ?? "Copied"}`;
          setTimeout(() => (label.textContent = before), 2000);
        }, () => {});
        return;
      }
      if (!target?.closest?.(".to-top")) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onClick);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
