"use client";

import { useEffect } from "react";

/**
 * Small page-wide motion (§14.5), one listener each, no render:
 * - Magnetic buttons: a cyan or light main button leans a few pixels toward
 *   the pointer. Mouse and trackpad only; none with reduced motion.
 * - Back to top: shown once the page has scrolled a couple of screens; the
 *   link works without this script (it jumps to #top), this makes it glide.
 */
export function ChromeMotion() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const root = document.documentElement;

    let pulled: HTMLElement | null = null;
    const release = () => {
      if (pulled) pulled.style.translate = "";
      pulled = null;
    };
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(".btn-primary:not([disabled]), .btn-light:not([disabled])") ?? null;
      if (el !== pulled) release();
      if (!el) return;
      pulled = el;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.translate = `${(x * 8).toFixed(1)}px ${(y * 6).toFixed(1)}px`;
    };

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

    if (fine && !reduced) {
      document.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerleave", release);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onClick);
    onScroll();
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", release);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick);
      cancelAnimationFrame(frame);
      release();
    };
  }, []);
  return null;
}
