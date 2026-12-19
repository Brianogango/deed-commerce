import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { allGuides } from "@/lib/store-content";

export const metadata: Metadata = {
  title: "Buying guides",
  description: "Straight answers to the questions people ask before buying a laptop, IT for a business or CCTV in Kenya, with today's prices from Deed.",
  alternates: { canonical: "/guides" },
};

/** Answer pages and buying guides (Phase 4). */
export default async function GuidesIndex() {
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Guides", href: "/guides" }]} />
      <p className="eyebrow">Buying guides</p>
      <h1 className="t-h1" style={{ margin: "8px 0 20px" }}>
        Straight answers, with today&apos;s prices.
      </h1>
      <ul className="guide-cards">
        {(await allGuides()).map((g) => (
          <li key={g.slug}>
            <Link href={`/guides/${g.slug}`} className="card guide-card">
              <span className="eyebrow">{g.topic}</span>
              <strong>{g.question}</strong>
              <span className="t-small t-muted">{g.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
