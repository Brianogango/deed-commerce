"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { COMPARE_KEY, readIds, writeIds } from "./compare-store";

const HIDDEN = ["/compare", "/checkout", "/b", "/xpress/app", "/sign-in"];

/** Floating "Compare (n)" pill once something is in the compare list. */
export function CompareBar() {
  const path = usePathname();
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setIds(readIds(COMPARE_KEY));
    sync();
    window.addEventListener("deed:ids", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("deed:ids", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  if (!ids.length || HIDDEN.some((h) => path === h || path.startsWith(`${h}/`))) return null;
  return (
    <div className="compare-bar" role="region" aria-label="Compare">
      <Link href={`/compare?ids=${ids.map(encodeURIComponent).join(",")}`} className="compare-go">
        Compare ({ids.length}) ›
      </Link>
      <button type="button" className="compare-clear" onClick={() => writeIds(COMPARE_KEY, [])} aria-label="Clear the compare list">
        Clear
      </button>
    </div>
  );
}
