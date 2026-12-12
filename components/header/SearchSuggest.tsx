"use client";

import { lazy, Suspense, useEffect, useState } from "react";

// The suggestions code loads only once someone starts using the search box, so it stays off every page's first load (§17).
const Panel = lazy(() => import("./SearchSuggestPanel"));

/** Suggestions while typing in the header search (SearchSuggestPanel), loaded on first focus. */
export function SearchSuggest({ inputId }: { inputId: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const input = document.getElementById(inputId);
    if (!input) return;
    const start = () => setOn(true);
    input.addEventListener("focus", start, { once: true });
    input.addEventListener("input", start, { once: true });
    if (document.activeElement === input) start();
    return () => {
      input.removeEventListener("focus", start);
      input.removeEventListener("input", start);
    };
  }, [inputId]);
  return on ? (
    <Suspense fallback={null}>
      <Panel inputId={inputId} />
    </Suspense>
  ) : null;
}
