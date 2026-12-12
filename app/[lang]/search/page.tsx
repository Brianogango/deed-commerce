import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import { Listing } from "@/components/Listing";
import { getProducts } from "@/lib/erp/client";
import { runSearch } from "@/lib/search";
import { formatKes } from "@/lib/format";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { whatsappLink } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/search">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.pages.searchTitle, ...pageMeta(lang, "/search"), robots: { index: false, follow: true } };
}

/**
 * Search results (A1.6). The query is turned into chips the customer can see
 * and remove. Only real catalogue products appear; nothing is invented to fit.
 */
export default async function SearchPage({ params, searchParams }: PageProps<"/[lang]/search">) {
  const { t: d } = await pageLang(params);
  const t = d.pages;
  const sp = await searchParams;
  const raw = sp.q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 120).trim() ?? "";
  const now = Date.now();
  const { interpretation, results, corrected } = q ? runSearch(await getProducts(), q, now) : { interpretation: { terms: [], chips: [] as { label: string; removeQuery: string }[], maxPrice: undefined }, results: [], corrected: undefined };

  const parts: string[] = [];
  if (interpretation.terms.length) parts.push(t.matching(interpretation.terms.join(" ")));
  if (interpretation.maxPrice) parts.push(t.under(formatKes(interpretation.maxPrice)));

  if (!q) {
    return (
      <div className="container">
        <div className="state">
          <div className="state-mark">
            <Icon name="magnifying-glass" />
          </div>
          <h1 className="t-h2">{t.searchDeed}</h1>
          <p>{t.searchHint}</p>
          <form action="/search" role="search" style={{ width: "100%" }}>
            <label className="search-field">
              <Icon name="magnifying-glass" />
              <span className="visually-hidden">{t.searchStore}</span>
              <input type="search" name="q" placeholder={t.searchPlaceholder} enterKeyHint="search" autoFocus />
            </label>
          </form>
        </div>
      </div>
    );
  }

  const head = (
    <div className="listing-head-copy search-head">
      <p className="eyebrow">{t.search}</p>
      <h1 className="t-h1 page-head-title">“{q}”</h1>
      {corrected ? (
        <p className="search-note search-corrected">
          <Icon name="magnifying-glass" />
          <span>{t.correctedTo(corrected.to)}</span>
        </p>
      ) : null}
      {results.length ? (
        <p className="search-note">
          <Icon name="magnifying-glass" />
          <span>
            {t.found(parts.join(" "))}{" "}
            <a href={`/ai?q=${encodeURIComponent(q)}`}>
              <strong>{t.refine}</strong>
            </a>
          </span>
        </p>
      ) : null}
      {interpretation.chips.length ? (
        <div className="understood" aria-label={t.understoodLabel}>
          <span className="t-small t-muted">{t.understood}</span>
          {interpretation.chips.map((c) => (
            <Link key={c.label} className="chip chip-sm is-selected" href={c.removeQuery ? `/search?q=${encodeURIComponent(c.removeQuery)}` : "/search"} aria-label={t.remove(c.label)}>
              {c.label} <Icon name="xmark" />
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );

  const empty = (
    <div className="state">
      <div className="state-mark">
        <Icon name="magnifying-glass" />
      </div>
      <h2 className="t-h3">{t.nothingTitle}</h2>
      <p>{t.nothingText}</p>
      <div className="action-row" style={{ gap: 12, justifyContent: "center" }}>
        <a className="btn btn-secondary" href={`/ai?q=${encodeURIComponent(q)}`}>
          <Icon name="comment" /> {t.askAssistant}
        </a>
        <a className="btn btn-outline" href={whatsappLink(t.lookingFor(q))}>
          <Icon name="whatsapp" /> {t.askWhatsapp}
        </a>
      </div>
    </div>
  );

  // The same filters and sorting as a category page, over the ranked results ("Best match" keeps the ranking).
  return <Listing title={`“${q}”`} basePath="/search" products={results} params={sp} now={now} ranked head={head} empty={empty} keep={["q"]} />;
}
