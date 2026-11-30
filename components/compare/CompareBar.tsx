"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { useText } from "@/components/LangProvider";

import { COMPARE_KEY, readIds, writeIds } from "./compare-store";

const HIDDEN = ["/compare", "/checkout", "/b", "/xpress/app", "/sign-in"];

/** Floating "Compare (n)" pill once something is in the compare list. */
export function CompareBar() {
  const t = useText({ en: { region: "Compare", go: "Compare", clear: "Clear", clearLabel: "Clear the compare list" }, sw: { region: "Linganisha", go: "Linganisha", clear: "Futa", clearLabel: "Futa orodha ya kulinganisha" } });
  const path = usePathname().replace(/^\/(en|sw)(?=\/|$)/, "") || "/";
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
    <div className="compare-bar" role="region" aria-label={t.region}>
      <Link href={`/compare?ids=${ids.map(encodeURIComponent).join(",")}`} className="compare-go">
        {t.go} ({ids.length}) ›
      </Link>
      <button type="button" className="compare-clear" onClick={() => writeIds(COMPARE_KEY, [])} aria-label={t.clearLabel}>
        {t.clear}
      </button>
    </div>
  );
}
