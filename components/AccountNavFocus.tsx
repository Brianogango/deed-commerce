"use client";

import { useEffect } from "react";

/**
 * On phones the account's sections are one row of pills; this brings the
 * current one into view so it isn't hidden off the edge. Nothing moves on
 * wide screens, where the sections are a sidebar.
 */
export function AccountNavFocus() {
  useEffect(() => {
    const nav = document.getElementById("account-nav");
    const current = nav?.querySelector<HTMLElement>("[aria-current='page']");
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, []);
  return null;
}
