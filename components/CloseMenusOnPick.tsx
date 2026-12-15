"use client";

import { useEffect } from "react";

/**
 * Closes a <details data-autoclose> menu (Sort by…) when one of its links is picked. The page only
 * changes its query, so the menu would otherwise stay open over the new results.
 */
export function CloseMenusOnPick() {
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("details[data-autoclose] a");
      const menu = link?.closest("details");
      if (menu) menu.removeAttribute("open");
    };
    document.addEventListener("click", on);
    return () => document.removeEventListener("click", on);
  }, []);
  return null;
}
