"use client";

import { useEffect } from "react";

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
    // The server renders the countdown. Load before its first tick or on interaction.
    let cleanup: (() => void) | undefined;
    let disposed = false;
    const events = ["scroll", "pointerdown", "keydown"];
    const stop = () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, load, true));
    };
    const load = () => {
      stop();
      void import("./chrome-effects").then(({ installChromeEffects }) => {
        if (!disposed) cleanup = installChromeEffects();
      }).catch(() => {});
    };
    const timer = window.setTimeout(load, 30_000);
    events.forEach((name) => window.addEventListener(name, load, { capture: true, passive: true }));
    if (window.scrollY || document.querySelector("[data-copy-link]")) load();
    return () => { disposed = true; stop(); cleanup?.(); };
  }, []);
  return null;
}
