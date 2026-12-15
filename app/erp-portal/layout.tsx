import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isMockMode } from "@/lib/erp/client";

// Made per visit, never at build, so a build needs no ERP (see app/[lang]/layout.tsx).
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Deed ERP · Customer portal (sample)", robots: { index: false, follow: false } };

/**
 * Test sites only: stand-ins for the ERP's customer portal pages (A3.9), so the
 * repair journey can be tried end to end. On the live site these pages are the
 * ERP's own; this folder answers 404.
 */
export default function SamplePortalLayout({ children }: { children: React.ReactNode }) {
  if (!isMockMode() || process.env.SITE_ENV === "production") notFound();
  return (
    <div className="portal">
      <header className="portal-bar">
        <strong>deed</strong> ERP <span className="t-muted">Customer portal · sample</span>
      </header>
      <p className="sample-bar">Sample ERP portal: on the live site this page is the ERP&apos;s own.</p>
      <main className="container portal-main">{children}</main>
    </div>
  );
}
