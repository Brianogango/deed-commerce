"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Any portal page that fails (most often Deed's system being slow or down) shows
 * this inside the portal menu instead of a crash, with a way to try again.
 */
export default function PortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="card stack-3" style={{ padding: 18 }} role="alert">
      <h1 className="t-h3">This page couldn&apos;t load</h1>
      <p className="t-body2">We couldn&apos;t reach Deed&apos;s system just now. Your requests and approvals are safe. Try again in a minute.</p>
      <p style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          Try again
        </button>
        <Link href="/b" className="btn btn-secondary">
          Dashboard
        </Link>
      </p>
    </section>
  );
}
