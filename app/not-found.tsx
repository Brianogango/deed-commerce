import Link from "next/link";

import { Icon } from "@/components/Icon";

/**
 * Not found (A1.20) for addresses outside the shop's /en and /sw pages, so it has no header around it and
 * doesn't know the language: it speaks both, like app/[lang]/not-found.tsx, and is its own main landmark.
 */
export default function NotFound() {
  return (
    <main id="main" className="container">
      <div className="state">
        <div className="state-mark">
          <Icon name="question" />
        </div>
        <h1 className="t-h2">We can&apos;t find that page</h1>
        <p lang="sw-KE">Hatukupata ukurasa huo.</p>
        <p>It may have moved. Try searching, or go back home.</p>
        <form action="/search" role="search" style={{ width: "100%", marginTop: 8 }}>
          <label className="search-field">
            <Icon name="magnifying-glass" />
            <span className="visually-hidden">Search Deed · Tafuta</span>
            <input type="search" name="q" placeholder="Search Deed · Tafuta" />
          </label>
        </form>
        <Link href="/" className="btn btn-secondary btn-block">
          Go to homepage · Mwanzo
        </Link>
      </div>
    </main>
  );
}
