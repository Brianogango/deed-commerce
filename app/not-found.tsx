import Link from "next/link";

import { Icon } from "@/components/Icon";

/** Not found (A1.20): say what happened and the one next step. */
export default function NotFound() {
  return (
    <div className="container">
      <div className="state">
        <div className="state-mark">
          <Icon name="question" />
        </div>
        <h1 className="t-h2">We can&apos;t find that page</h1>
        <p>It may have moved. Try searching, or go back home.</p>
        <form action="/search" role="search" style={{ width: "100%", marginTop: 8 }}>
          <label className="search-field">
            <Icon name="magnifying-glass" />
            <span className="visually-hidden">Search Deed</span>
            <input type="search" name="q" placeholder="Search Deed" />
          </label>
        </form>
        <Link href="/" className="btn btn-secondary btn-block">
          Go to homepage
        </Link>
      </div>
    </div>
  );
}
