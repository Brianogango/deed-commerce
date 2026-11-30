"use client";

import { useEffect } from "react";

/**
 * ERP unreachable (A1.20): pages that were already built keep working from the
 * CDN; a page that needs fresh data says so, nothing is charged, and the one
 * next step is to try again.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="container">
      <div className="state">
        <div className="state-mark warn" aria-hidden="true">
          !
        </div>
        <h1 className="t-h2">This page is paused for a moment</h1>
        <p>We can&apos;t reach our stock system right now, so we can&apos;t show live prices on this page.</p>
        <button type="button" className="btn btn-secondary btn-block" onClick={reset}>
          Try again
        </button>
        <span className="badge" style={{ background: "var(--success-bg)", color: "var(--success)", letterSpacing: 0, textTransform: "none" }}>
          Nothing has been charged
        </span>
      </div>
    </div>
  );
}
