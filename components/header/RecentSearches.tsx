"use client";

import Link from "@/components/StoreLink";
import { useEffect, useState } from "react";

/** The shopper's last few searches, kept on this phone only (localStorage), newest first. */
export const RECENT_KEY = "deed_recent_searches";
const MAX = 5;
const EVENT = "deed:recent-searches";

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((s): s is string => typeof s === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Saved from the results page: the same words in another case or spacing count once. */
export function rememberSearch(q: string) {
  const query = q.trim().replace(/\s+/g, " ").slice(0, 80);
  if (query.length < 2) return;
  try {
    const next = [query, ...read().filter((s) => s.toLowerCase() !== query.toLowerCase())].slice(0, MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Private mode or storage full: nothing to remember, nothing breaks.
  }
}

export function RecentSearches({ label, clearLabel }: { label: string; clearLabel: string }) {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    const load = () => setItems(read());
    load();
    window.addEventListener(EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, []);
  if (!items.length) return null;
  return (
    <div className="search-recent">
      <div className="search-recent-head">
        <p className="eyebrow">{label}</p>
        <button
          type="button"
          className="link-plain search-recent-clear"
          onClick={() => {
            try {
              localStorage.removeItem(RECENT_KEY);
            } catch {}
            setItems([]);
          }}
        >
          {clearLabel}
        </button>
      </div>
      <div className="chips">
        {items.map((s) => (
          <Link key={s} href={`/search?q=${encodeURIComponent(s)}`} className="chip" prefetch={false}>
            {s}
          </Link>
        ))}
      </div>
    </div>
  );
}
