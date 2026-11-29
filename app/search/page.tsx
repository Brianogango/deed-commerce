import type { Metadata } from "next";
import Link from "next/link";

import { Icon } from "@/components/Icon";
import { ProductGrid } from "@/components/ProductCard";
import { interpretQuery, searchProducts } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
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

  const parts: string[] = [];
  if (interpretation.terms.length) parts.push(`matching “${interpretation.terms.join(" ")}”`);
  if (interpretation.maxPrice) parts.push(`under ${formatKes(interpretation.maxPrice)}`);

  return (
    <div className="container">
      {q ? (
        <>
          <header style={{ margin: "16px 0 0" }}>
            <p className="eyebrow">Search</p>
            <h1 className="t-h1 page-head-title">“{q}”</h1>
          </header>
          {results.length ? (
            <p className="search-note">
              <Icon name="magnifying-glass" />
              <span>
                Showing {results.length} {results.length === 1 ? "product" : "products"} {parts.join(" ")}.{" "}
                <a href={whatsappLink(`Hello Deed, I'm looking for: ${q}`)}>
                  <strong>Ask us on WhatsApp to refine.</strong>
                </a>
              </span>
            </p>
          ) : null}
          {interpretation.chips.length ? (
            <div className="understood" aria-label="What we searched for">
              <span className="t-small t-muted">Understood as:</span>
              {interpretation.chips.map((c) => (
                <Link key={c.label} className="chip chip-sm is-selected" href={c.removeQuery ? `/search?q=${encodeURIComponent(c.removeQuery)}` : "/search"} aria-label={`Remove ${c.label}`}>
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
              <h2 className="t-h3">Nothing in stock matches that</h2>
              <p>Try fewer words, or tell us what you need on WhatsApp and we&apos;ll find it.</p>
              <a className="btn btn-secondary" href={whatsappLink(`Hello Deed, I'm looking for: ${q}`)}>
                <Icon name="whatsapp" /> Ask on WhatsApp
              </a>
            </div>
          )}
        </>
      ) : (
        <div className="state">
          <div className="state-mark">
            <Icon name="magnifying-glass" />
          </div>
          <h1 className="t-h2">Search Deed</h1>
          <p>Search by model, brand or what you need it for, like “laptop for school under 35k”.</p>
          <form action="/search" role="search" style={{ width: "100%" }}>
            <label className="search-field">
              <Icon name="magnifying-glass" />
              <span className="visually-hidden">Search the store</span>
              <input type="search" name="q" placeholder="Try “ThinkPad 16GB under 40k”" enterKeyHint="search" autoFocus />
            </label>
          </form>
        </div>
      )}
    </div>
  );
}
