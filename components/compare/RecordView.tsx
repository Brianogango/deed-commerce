"use client";

import { useEffect } from "react";

import { MAX_RECENT, readIds, RECENT_KEY, writeIds } from "./compare-store";

/**
 * Remembers a product view in this browser (no tracking on the server).
 * Its own module, so product pages don't ship the "Recently viewed" list.
 */
export function RecordView({ productId }: { productId: string }) {
  useEffect(() => {
    writeIds(RECENT_KEY, [productId, ...readIds(RECENT_KEY).filter((x) => x !== productId)].slice(0, MAX_RECENT));
  }, [productId]);
  return null;
}
