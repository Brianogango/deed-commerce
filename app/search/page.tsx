import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import { ProductGrid } from "@/components/ProductCard";
import { interpretQuery, searchProducts } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true },
};

/**
 * Search results (A1.6). The query is turned into chips the customer can see
 * and remove. Only real catalogue products appear; nothing is invented to fit.
 */
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 120).trim() ?? "";
  const now = Date.now();
  const interpretation = interpretQuery(q);
  const results = q ? searchProducts(await getProducts(), interpretation, now) : [];

  return (
    <div className="container">
      <form action="/search" role="search" className="search-page-form">
        <label className="search-field">
          <Icon name="magnifying-glass" />
          <span className="visually-hidden">Search the store</span>
          <input type="search" name="q" defaultValue={q} placeholder="Try “ThinkPad 16GB under 40k”" enterKeyHint="search" />
        </label>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      {q ? (
        <>
          <h1 className="t-h2" style={{ marginTop: 28 }}>
            {results.length ? `${results.length} ${results.length === 1 ? "result" : "results"} for “${q}”` : `No results for “${q}”`}
          </h1>
          {interpretation.chips.length ? (
            <div className="chips" style={{ margin: "14px 0 22px" }} aria-label="What we searched for">
              <span className="t-small t-muted" style={{ alignSelf: "center" }}>
                We looked for:
              </span>
              {interpretation.chips.map((c) => (
                <Link key={c.label} className="chip is-selected" href={c.removeQuery ? `/search?q=${encodeURIComponent(c.removeQuery)}` : "/search"} aria-label={`Remove ${c.label}`}>
                  {c.label} <Icon name="xmark" />
                </Link>
              ))}
            </div>
          ) : null}
          {results.length ? (
            <ProductGrid products={results} now={now} />
          ) : (
            <div className="state">
              <div className="state-mark">
                <Icon name="magnifying-glass" />
              </div>
              <p>Try fewer words, or tell us what you need on WhatsApp and we&apos;ll find it.</p>
              <a className="btn btn-secondary" href={whatsappLink(`Hello Deed, I'm looking for: ${q}`)}>
                <Icon name="whatsapp" /> Ask on WhatsApp
              </a>
            </div>
          )}
        </>
      ) : (
        <div className="state">
          <h1 className="t-h2">Search Deed</h1>
          <p>Search by model, brand or what you need it for, like “laptop for school under 35k”.</p>
        </div>
      )}
    </div>
  );
}
