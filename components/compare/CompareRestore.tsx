"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { COMPARE_KEY, readIds } from "./compare-store";

/**
 * /compare with no list in its address (a bookmark, the Back button, typing it): open the list the
 * browser already holds, the same one the Compare tray counts. With nothing saved, the page's empty
 * state stays.
 */
export function CompareRestore() {
  const router = useRouter();
  useEffect(() => {
    const ids = readIds(COMPARE_KEY);
    if (ids.length) router.replace(`/compare?ids=${ids.map(encodeURIComponent).join(",")}`);
  }, [router]);
  return null;
}
