"use client";

import { useEffect } from "react";

import { COMPARE_KEY, writeIds } from "./compare-store";

/** The compare page's URL is the truth; keep the stored list in step with it (after a removal, say). */
export function CompareSync({ ids }: { ids: string[] }) {
  useEffect(() => {
    writeIds(COMPARE_KEY, ids);
  }, [ids]);
  return null;
}
