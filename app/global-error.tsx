"use client";

import { useEffect } from "react";

import "./globals.css";

/**
 * The last resort: shown only when the page frame itself (header, footer, language) fails, which
 * app/[lang]/error.tsx can't catch. It replaces the whole document, so it brings its own <html> and
 * styles, and speaks both languages because the language may be what failed to load.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en-KE">
      <body>
        <main id="main" className="container">
          <div className="state">
            <div className="state-mark warn" aria-hidden="true">
              !
            </div>
            <h1 className="t-h2">The shop couldn&apos;t load</h1>
            <p lang="sw-KE">Duka halikupakia.</p>
            <p role="alert">
              If you tried to pay, check for a payment confirmation before trying again.{" "}
              <span lang="sw-KE">Ikiwa ulijaribu kulipa, angalia ujumbe wa malipo kabla ya kujaribu tena.</span>
            </p>
            <button type="button" className="btn btn-secondary btn-block" onClick={reset}>
              Try again · Jaribu tena
            </button>
            {/* A full page load, not a client move: the app's own code may be what broke. */}
            <a href="/" className="text-link">
              Go to homepage · Mwanzo
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
