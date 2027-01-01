import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { localePath, pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { ProductGrid } from "@/components/ProductCard";
import { oneCardPerModel, sortProducts } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { itemListLd } from "@/lib/structured-data";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export const revalidate = 3600;

// Made on first visit and then cached (see app/[lang]/layout.tsx): the build needs no ERP.
export function generateStaticParams() {
  return [];
}

async function load(slug: string) {
  const products = (await getProducts()).filter((p) => p.brandSlug === slug);
  return { name: products[0]?.brand, products };
}

export async function generateMetadata({ params }: PageProps<"/[lang]/brands/[brand]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  const { brand } = await params;
  const { name } = await load(brand);
  if (!name) return {};
  return { title: t.pages.brandAt(name), description: t.pages.brandDescription(name), ...pageMeta(lang, `/brands/${brand}`) };
}

type Show = "all" | "renewed" | "new" | string;

function matches(p: Product, show: Show): boolean {
  if (show === "all") return true;
  if (show === "renewed") return p.mode === "deed_renewed";
  if (show === "new") return p.mode === "new_stocked" || p.mode === "new_vendor";
  return p.categorySlug === show;
}

/** One brand's range across conditions and categories (A1.11). */
export default async function BrandPage({ params, searchParams }: PageProps<"/[lang]/brands/[brand]">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.pages;
  const { brand } = await params;
  const { name, products } = await load(brand);
  if (!name) notFound();

  const raw = (await searchParams).show;
  const show: Show = (Array.isArray(raw) ? raw[0] : raw) ?? "all";
  const now = Date.now();
  const hasRenewed = products.some((p) => p.mode === "deed_renewed");
  const hasNew = products.some((p) => p.mode !== "deed_renewed");
  const otherCategories = [...new Map(products.filter((p) => !/laptops$/i.test(p.categoryName)).map((p) => [p.categorySlug, p.categoryName])).entries()];
  const chips: { key: Show; label: string }[] = [
    { key: "all", label: t.all },
    ...(hasRenewed ? [{ key: "renewed", label: t.renewed }] : []),
    ...(hasNew && hasRenewed ? [{ key: "new", label: t.newItems }] : []),
    ...otherCategories.map(([slug, label]) => ({ key: slug, label })),
  ];
  const shown = oneCardPerModel(sortProducts(products.filter((p) => matches(p, show)), "best", now), now);
  const kinds = [...new Set(products.map((p) => p.categoryName.toLowerCase().replace(/^(renewed|new) /, "")))].slice(0, 3).join(", ");

  return (
    <div className="container">
      <Breadcrumbs items={[{ name, href: `/brands/${brand}` }]} />
      <header className="page-head">
        <div>
          <p className="eyebrow">{t.brand}</p>
          <h1 className="t-h1 page-head-title">{t.brandAt(name)}</h1>
          <p className="t-body2">{t.brandLine(name, kinds, hasRenewed)}</p>
        </div>
      </header>
      {chips.length > 1 ? (
        <nav className="chips" aria-label={t.show} style={{ marginBottom: 20 }}>
          {chips.map((c) => (
            <Link key={c.key} href={c.key === "all" ? `/brands/${brand}` : `/brands/${brand}?show=${c.key}`} className={`chip chip-sm${show === c.key ? " is-selected" : ""}`} aria-current={show === c.key ? "page" : undefined} scroll={false}>
              {c.label}
            </Link>
          ))}
        </nav>
      ) : null}
      <ProductGrid products={shown} now={now} />
      <JsonLd data={itemListLd(shown, (path) => localePath(lang, path))} />
    </div>
  );
}
