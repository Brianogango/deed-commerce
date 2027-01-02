import { withRules } from "@/lib/shop-rules";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { ProductGrid } from "@/components/ProductCard";
import { oneCardPerModel } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { formatLongDate } from "@/lib/format";
import { DEFAULT_SHARE_IMAGE } from "@/lib/i18n";
import { GUIDES } from "@/lib/guides/content";
import { guideFor } from "@/lib/store-content";
import { articleLd, faqLd } from "@/lib/structured-data";

// Prices and stock in a guide are today's: refreshed hourly and when the catalogue changes.
export const revalidate = 3600;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/guides/[slug]">): Promise<Metadata> {
  const g = await guideFor((await params).slug);
  if (!g) return {};
  return { title: g.title, description: g.description, alternates: { canonical: `/guides/${g.slug}` }, openGraph: { title: g.question, description: g.description, type: "article", url: `/guides/${g.slug}`, siteName: "Deed Technologies", locale: "en_KE", images: [DEFAULT_SHARE_IMAGE], modifiedTime: g.updated } };
}

/** An answer page (Phase 4, §17): the answer first, then the detail, today's stock and an FAQ. */
export default async function GuidePage({ params }: PageProps<"/[lang]/guides/[slug]">) {
  const g = await guideFor((await params).slug);
  if (!g) notFound();
  const products = await getProducts();
  const ctx = { products, now: Date.now() };
  // One card per renewed model among the picks (oneCardPerModel); the FAQs still count every unit.
  const picks = g.picks?.({ ...ctx, products: oneCardPerModel(products, ctx.now) }) ?? [];
  const faqs = withRules(g.faqs(ctx));
  // The page changes when its wording or the stock it quotes changes.
  const catalogueUpdated = products.reduce((d, p) => (p.updatedAt > d ? p.updatedAt : d), g.updated);
  const modified = catalogueUpdated > g.updated ? catalogueUpdated : g.updated;
  const crumbs = [
    { name: "Guides", href: "/guides" },
    { name: g.title, href: `/guides/${g.slug}` },
  ];
  return (
    <div className="container">
      <Breadcrumbs items={crumbs} />
      <article className="guide prose">
        <p className="eyebrow">
          {g.topic} guide · updated {formatLongDate(new Date(modified))}
        </p>
        <h1 className="t-h1">{g.question}</h1>
        <div className="answer-box">
          <p className="eyebrow">Short answer</p>
          <p>{g.answer(ctx)}</p>
        </div>
        {g.body(ctx)}
      </article>
      {picks.length ? (
        <section className="section" aria-labelledby="picks">
          <h2 className="t-h3" id="picks" style={{ marginBottom: 14 }}>
            {g.picksTitle ?? "In stock today"}
          </h2>
          <ProductGrid products={picks} now={ctx.now} />
        </section>
      ) : null}
      <section className="section guide prose" aria-labelledby="faq">
        <h2 id="faq">Questions people ask</h2>
        {faqs.map((f) => (
          <details key={f.q} className="faq">
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
        {g.cta ? (
          <p style={{ marginTop: 20 }}>
            <Link href={g.cta.href} className="btn btn-secondary">
              {g.cta.label}
            </Link>
          </p>
        ) : null}
        <p className="t-small t-muted" style={{ marginTop: 20 }}>
          Prices exclude VAT and are today&apos;s; stock changes during the day. <Link href="/guides">More guides</Link>
        </p>
      </section>
      <JsonLd data={articleLd({ title: g.question, description: g.description, path: `/guides/${g.slug}`, published: g.updated, modified })} />
      <JsonLd data={faqLd(faqs)} />
    </div>
  );
}
