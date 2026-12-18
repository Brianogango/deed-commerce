"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Fetch optional panels just before they scroll into view. */
export function NearViewport({ children }: { children: ReactNode }) {
  const marker = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!marker.current || !("IntersectionObserver" in window)) {
      setReady(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        setReady(true);
      }
    }, { rootMargin: "600px" });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, []);
  return ready ? children : <div ref={marker} aria-hidden="true" />;
}
