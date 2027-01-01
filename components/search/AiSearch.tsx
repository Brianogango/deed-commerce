"use client";

import Link from "@/components/StoreLink";
import { type ReactNode, useEffect, useState } from "react";

import { useLang, useText } from "@/components/LangProvider";
import type { AiSearchResult } from "@/lib/ai/search";
import { formatKes } from "@/lib/format";

/**
 * AI search on the results page (lib/ai/search.ts). Loads after the keyword results are on screen and
 * sits above them: what the search was understood as, up to four picks with why each fits, and searches
 * to try next. When AI search is off, rate-limited or fails, it quietly leaves the page as it was.
 */
export function AiSearch({ q, icons }: { q: string; icons: { sparkles: ReactNode; comment: ReactNode } }) {
  const lang = useLang();
  const t = useText({
    en: {
      label: "Deed AI",
      reading: "Reading your search…",
      picks: "Picks for you",
      tryAlso: "Try also",
      refine: "Refine with the shopping assistant",
      sample: "Sample",
      none: "Nothing in stock fits all of that. These searches may find something close.",
      note: "Picks come from Deed's catalogue at today's prices. The full results are below.",
    },
    sw: {
      label: "Deed AI",
      reading: "Tunasoma utafutaji wako…",
      picks: "Mapendekezo kwako",
      tryAlso: "Jaribu pia",
      refine: "Boresha na msaidizi wa ununuzi",
      sample: "Mfano",
      none: "Hakuna bidhaa iliyopo inayotimiza yote hayo. Tafuta hizi upate zinazokaribia.",
      note: "Mapendekezo yanatoka kwenye katalogi ya Deed kwa bei za leo. Matokeo yote yako hapa chini.",
    },
  });
  const [state, setState] = useState<"loading" | "hidden" | AiSearchResult>("loading");

  useEffect(() => {
    const ctrl = new AbortController();
    setState("loading");
    fetch("/api/search/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q, lang }), signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<AiSearchResult>) : null))
      .then((d) => setState(d && (d.picks.length || d.suggestions.length) ? d : "hidden"))
      .catch((e: unknown) => {
        if ((e as { name?: string })?.name !== "AbortError") setState("hidden");
      });
    return () => ctrl.abort();
  }, [q, lang]);

  if (state === "hidden") return null;

  if (state === "loading") {
    return (
      <section className="ai-search is-loading" aria-busy="true" aria-label={t.label}>
        <p className="ai-search-head">
          <span className="ai-search-mark">{icons.sparkles}</span>
          <strong>{t.label}</strong>
          <span className="t-muted">{t.reading}</span>
        </p>
        <div className="ai-search-picks" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="ai-search-pick is-ghost" />
          ))}
        </div>
      </section>
    );
  }

  const r = state;
  return (
    <section className="ai-search" aria-label={t.label}>
      <p className="ai-search-head">
        <span className="ai-search-mark">{icons.sparkles}</span>
        <strong>{t.label}</strong>
        {r.sample ? <span className="ai-search-sample">{t.sample}</span> : null}
      </p>
      <p className="ai-search-summary">{r.summary}</p>
      {r.understood.length ? (
        <ul className="ai-search-understood">
          {r.understood.map((u) => (
            <li key={u} className="chip chip-sm">
              {u}
            </li>
          ))}
        </ul>
      ) : null}

      {r.picks.length ? (
        <>
          <h2 className="eyebrow ai-search-eyebrow">{t.picks}</h2>
          <ul className="ai-search-picks">
            {r.picks.map((p) => (
              <li key={p.id}>
                <Link className="ai-search-pick" href={p.href} prefetch={false}>
                  <span className="ai-search-img" aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.image ? <img src={p.image.url} alt="" width={96} height={77} loading="lazy" decoding="async" /> : null}
                  </span>
                  <span className="ai-search-text">
                    <strong>{p.name}</strong>
                    {p.specs ? <span className="t-small t-muted">{p.specs}</span> : null}
                    <span className="ai-search-reason">{p.reason}</span>
                    <span className="ai-search-price">
                      {formatKes(p.price)}
                      {p.was ? <s>{formatKes(p.was)}</s> : null}
                      <span className={`t-small ${p.orderable ? "ai-search-in" : "t-muted"}`}>{p.availability}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="t-body2">{t.none}</p>
      )}

      {r.suggestions.length ? (
        <div className="ai-search-try">
          <span className="t-small t-muted">{t.tryAlso}</span>
          {r.suggestions.map((s) => (
            <Link key={s} className="chip chip-sm" href={`/search?q=${encodeURIComponent(s)}`}>
              {s}
            </Link>
          ))}
        </div>
      ) : null}

      <p className="ai-search-foot t-small">
        <span className="t-muted">{t.note}</span>{" "}
        <a href={`/ai?q=${encodeURIComponent(q)}`}>
          {icons.comment} {t.refine}
        </a>
      </p>
    </section>
  );
}
