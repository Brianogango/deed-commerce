import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { after } from "next/server";

import { Icon } from "@/components/Icon";
import { Listing } from "@/components/Listing";
import { AiSearch } from "@/components/search/AiSearch";
import { assistantMode } from "@/lib/ai/assistant";
import { getProducts } from "@/lib/erp/client";
import { availability, currentPrice, productHref } from "@/lib/catalog";
import { runSearch, wantsLaptop, isComputer } from "@/lib/search";
import { looksLikeANeed } from "@/lib/search-need";
import { recordSearchMiss } from "@/lib/search-misses";
import { formatKes } from "@/lib/format";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { whatsappLink } from "@/lib/site";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/search">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.pages.searchTitle, ...pageMeta(lang, "/search"), robots: { index: false, follow: true } };
}

/**
 * Search results (A1.6). The query is turned into chips the customer can see
 * and remove. Only real catalogue products appear; nothing is invented to fit.
 *
 * Searches written in plain words ("laptop for design school under 60k"), searches the keywords barely
 * answer, and searches sent from the header's "Ask Deed AI" row also get the AI reading above the results
 * (components/search/AiSearch.tsx): what was understood, picks with reasons, and searches to try next.
 */
export default async function SearchPage({ params, searchParams }: PageProps<"/[lang]/search">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.pages;
  const sp = await searchParams;
  const raw = sp.q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 120).trim() ?? "";
  const now = Date.now();
  const catalogue = q ? await getProducts() : [];
  const { interpretation, results, corrected } = q ? runSearch(catalogue, q, now) : { interpretation: { terms: [], chips: [] as { label: string; removeQuery: string }[], maxPrice: undefined }, results: [], corrected: undefined };

  // Count searches that found nothing (ERP: Catalogue › Searches), after the page is sent. Not when the
  // catalogue itself is empty (the ERP is down), and not for later pages of the same search.
  if (q && !results.length && catalogue.length && !sp.page) after(() => recordSearchMiss(q).catch((e) => console.error("[search-miss]", e)));

  const ai = Boolean(q) && assistantMode() !== "off" && (sp.ai === "1" || looksLikeANeed(q) || results.length < 4);

  // After a spelling correction the typed words aren't repeated as "Understood as" chips (the note says what we searched).
  const chips = corrected ? interpretation.chips.filter((c) => !q.toLowerCase().includes(c.label.toLowerCase())) : interpretation.chips;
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
          <form action={lang === "sw" ? "/sw/search" : "/search"} role="search" style={{ width: "100%" }}>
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
      {/* One note: the spelling we searched for instead when there was one, else what was matched. */}
      {corrected || results.length ? (
        <p className={`search-note${corrected ? " search-corrected" : ""}`}>
          <Icon name="magnifying-glass" />
          <span>
            {corrected ? t.correctedTo(corrected.to) : t.found(parts.join(" "))}{" "}
            {results.length ? (
              <a href={`/ai?q=${encodeURIComponent(corrected?.to ?? q)}`}>
                <strong>{t.refine}</strong>
              </a>
            ) : null}
          </span>
        </p>
      ) : null}
      {/* "Understood as: hp" for a search of "hp" says nothing new: only shown when it adds something. */}
      {chips.length && !(chips.length === 1 && chips[0]!.label.trim().toLowerCase() === q.trim().toLowerCase()) ? (
        <div className="understood" aria-label={t.understoodLabel}>
          <span className="t-small t-muted">{t.understood}</span>
          {chips.map((c) => (
            <Link key={c.label} className="chip chip-sm is-selected" href={c.removeQuery ? `/search?q=${encodeURIComponent(c.removeQuery)}` : "/search"} aria-label={t.remove(c.label)}>
              {c.label} <Icon name="xmark" />
            </Link>
          ))}
        </div>
      ) : null}
      {ai ? <AiSearch q={q} icons={{ sparkles: <Icon name="sparkles" />, comment: <Icon name="comment" /> }} /> : null}
    </div>
  );

  const sw = lang === "sw";
  // Keep recommendations separate from exact results and respect a stated budget.
  const alternatives = !results.length && wantsLaptop(interpretation.terms)
    ? catalogue.filter((p) => p.departmentSlug === "laptops" && isComputer(p) && availability(p).orderable &&
        (interpretation.maxPrice === undefined || currentPrice(p, now) <= interpretation.maxPrice))
        .sort((a, b) => currentPrice(a, now) - currentPrice(b, now)).slice(0, 3)
    : [];
  const empty = (
    <div className="state">
      <div className="state-mark">
        <Icon name="magnifying-glass" />
      </div>
      <h2 className="t-h3">{t.nothingTitle}</h2>
      <form action={lang === "sw" ? "/sw/search" : "/search"} className="action-row" role="search">
        <label className="search-field">
          <span className="visually-hidden">{t.searchStore}</span>
          <input type="search" name="q" defaultValue={q} enterKeyHint="search" />
        </label>
        <button className="btn btn-primary" type="submit">{sw ? "Tafuta" : "Search"}</button>
      </form>
      {alternatives.length ? (
        <section>
          <h3 className="t-h3">{sw ? "Laptop nyingine zinazopatikana" : "Other available laptops"}</h3>
          {alternatives.map((p) => (
            <p key={p.id}><Link href={productHref(p)} className="text-link">{p.name} · {formatKes(currentPrice(p, now))} {sw ? "bila VAT" : "excl. VAT"}</Link></p>
          ))}
        </section>
      ) : null}
      <Link href="/" className="text-link">{sw ? "Vinjari bidhaa zote" : "Browse all departments"}</Link>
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
  return <Listing title={`“${q}”`} basePath="/search" products={results} params={sp} now={now} ranked head={head} empty={empty} keep={["q", "ai"]} />;
}
