"use client";

import { useEffect } from "react";

import { formatTimeLeft } from "@/lib/format";

/**
 * Small page-wide behaviour (§14.5), one listener each, no render:
 * - Back to top: shown once the page has scrolled a couple of screens; the
 *   link works without this script (it jumps to #top), this makes it glide.
 * - "Copy link" on product pages: copies the address and says so in place.
 * - Sale time left ("2d 13h", any [data-ends-at]): pages are pre-built and refreshed
 *   hourly, so the server's text is brought up to date here and every 30 s.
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
        // Past the top of the page: phones fold the header to logo and search (more room for products).
        root.classList.toggle("is-past-top", window.scrollY > 160);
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

    const tick = () =>
      document.querySelectorAll<HTMLElement>("[data-ends-at]").forEach((el) => {
        const text = formatTimeLeft(el.dataset.endsAt!, Date.now(), el.dataset.lang === "sw" ? "sw" : "en");
        if (el.textContent !== text) el.textContent = text;
      });
    tick();
    const timer = setInterval(tick, 30_000);

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onClick);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick);
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, []);
  return null;
}
