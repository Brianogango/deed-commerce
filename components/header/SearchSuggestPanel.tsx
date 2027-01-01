"use client";

import Link from "@/components/StoreLink";
import { useEffect, useRef, useState } from "react";

import { useText } from "@/components/LangProvider";
import { formatKes } from "@/lib/format";
import { looksLikeANeed } from "@/lib/search-need";

interface Data {
  query: string;
  corrected?: string;
  categories: { name: string; href: string; count: number }[];
  products: { id: string; name: string; href: string; price: number; image?: string; note: string }[];
  ai?: boolean;
}

function Sparkles() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M9 2l1.8 4.7L15.5 8.5l-4.7 1.8L9 15l-1.8-4.7L2.5 8.5l4.7-1.8zM18 12l1 2.6 2.6 1-2.6 1L18 19.2l-1-2.6-2.6-1 2.6-1zM17 2l.7 1.8 1.8.7-1.8.7L17 7l-.7-1.8-1.8-.7 1.8-.7z" />
    </svg>
  );
}

/**
 * Suggestions as the customer types in the header search: matching categories and products from
 * /api/search/suggest. Until two letters are typed, or when nothing matches, the popular searches
 * (server-rendered beside this) stay in view. Arrow down moves from the box into the list.
 */
export default function SearchSuggestPanel({ inputId }: { inputId: string }) {
  const t = useText({
    en: { products: "Products", categories: "Categories", all: (q: string) => `See all results for “${q}”`, fixed: (q: string) => `Showing results for “${q}”`, items: (n: number) => `${n} items`, askAi: "Ask Deed AI", askAiHint: "Picks for this need, with why each fits" },
    sw: { products: "Bidhaa", categories: "Aina", all: (q: string) => `Ona matokeo yote ya “${q}”`, fixed: (q: string) => `Tunaonyesha matokeo ya “${q}”`, items: (n: number) => `bidhaa ${n}`, askAi: "Uliza Deed AI", askAiHint: "Mapendekezo na sababu zake" },
  });
  const [data, setData] = useState<Data | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const input = document.getElementById(inputId) as HTMLInputElement | null;
    if (!input) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ctrl: AbortController | undefined;
    const run = () => {
      const q = input.value.trim();
      clearTimeout(timer);
      if (q.length < 2) {
        ctrl?.abort();
        setData(null);
        return;
      }
      timer = setTimeout(() => {
        ctrl?.abort();
        ctrl = new AbortController();
        fetch(`/api/search/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
          .then((r) => (r.ok ? r.json() : null))
          .then((d: Data | null) => {
            if (d && input.value.trim() === d.query) setData(d);
          })
          .catch(() => {});
      }, 140);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        const first = box.current?.querySelector<HTMLAnchorElement>("a");
        if (first) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    input.addEventListener("input", run);
    input.addEventListener("keydown", onKey);
    // Loaded after the first keystroke: catch up with what is already typed.
    if (input.value.trim().length >= 2) run();
    return () => {
      clearTimeout(timer);
      ctrl?.abort();
      input.removeEventListener("input", run);
      input.removeEventListener("keydown", onKey);
    };
  }, [inputId]);

  // The popular searches hide while there are suggestions to show.
  const found = Boolean(data && (data.products.length || data.categories.length));
  // Plain-words searches, and searches the catalogue words don't answer, can go to AI search instead.
  const askAi = Boolean(data?.ai && data.query.length >= 2 && (looksLikeANeed(data.query) || !found));
  const has = found || askAi;
  useEffect(() => {
    box.current?.closest(".search-panel")?.toggleAttribute("data-suggesting", has);
  }, [has]);

  const onListKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const links = [...(box.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
    const i = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (i < 0) return;
    e.preventDefault();
    if (e.key === "ArrowUp" && i === 0) document.getElementById(inputId)?.focus();
    else links[Math.min(links.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  };

  return (
    <div ref={box} className="search-suggest" onKeyDown={onListKey}>
      <p className="visually-hidden" role="status" aria-live="polite">
        {has ? `${data!.products.length + data!.categories.length + (askAi ? 1 : 0)} suggestions` : ""}
      </p>
      {has ? (
        <>
          {askAi ? (
            <Link className="search-suggest-ai" href={`/search?q=${encodeURIComponent(data!.query)}&ai=1`} prefetch={false}>
              <span className="search-suggest-ai-mark" aria-hidden="true">
                <Sparkles />
              </span>
              <span className="search-suggest-name">
                <strong>
                  {t.askAi}: “{data!.query}”
                </strong>
                <span className="t-small t-muted">{t.askAiHint}</span>
              </span>
            </Link>
          ) : null}
          {data!.corrected ? <p className="search-suggest-fixed t-small t-muted">{t.fixed(data!.corrected)}</p> : null}
          {data!.categories.length ? (
            <>
              <p className="eyebrow">{t.categories}</p>
              <ul className="search-suggest-cats">
                {data!.categories.map((c) => (
                  <li key={c.href}>
                    <Link href={c.href} prefetch={false}>
                      <span>{c.name}</span>
                      <span className="t-small t-muted">{t.items(c.count)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {data!.products.length ? (
            <>
              <p className="eyebrow">{t.products}</p>
              <ul className="search-suggest-items">
                {data!.products.map((p) => (
                  <li key={p.id}>
                    <Link href={p.href} prefetch={false}>
                      <span className="search-suggest-img" aria-hidden="true">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.image ? <img src={p.image} alt="" width={40} height={32} loading="lazy" /> : null}
                      </span>
                      <span className="search-suggest-name">
                        <strong>{p.name}</strong>
                        <span className="t-small t-muted">{p.note}</span>
                      </span>
                      <span className="search-suggest-price">{formatKes(p.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {found ? (
          <Link className="search-suggest-all" href={`/search?q=${encodeURIComponent(data!.query)}`} prefetch={false}>
            {t.all(data!.query)} ›
          </Link>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
