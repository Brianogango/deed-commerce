"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { rememberSearch } from "./RecentSearches";

/**
 * On the results page the header's search box keeps what was searched for ("elitbook"), so the
 * shopper can fix a word instead of typing it all again. Elsewhere the box is left as it is.
 */
export function SearchQuerySync() {
  const pathname = usePathname();
  const params = useSearchParams();
  useEffect(() => {
    if (!/\/search$/.test(pathname)) return;
    const q = params.get("q") ?? "";
    rememberSearch(q);
    document.querySelectorAll<HTMLInputElement>('form[role="search"] input[name="q"]').forEach((i) => {
      if (document.activeElement !== i) i.value = q;
    });
  }, [pathname, params]);
  return null;
}
