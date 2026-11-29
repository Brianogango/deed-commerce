import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { ProductGrid } from "@/components/ProductCard";
import { sortProducts } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { itemListLd } from "@/lib/structured-data";

export const revalidate = 3600;

export async function generateStaticParams() {
  const products = await getProducts();
  return [...new Set(products.map((p) => p.brandSlug))].map((brand) => ({ brand }));
}

async function load(slug: string) {
  const products = (await getProducts()).filter((p) => p.brandSlug === slug);
  return { name: products[0]?.brand, products };
}

export async function generateMetadata({ params }: PageProps<"/brands/[brand]">): Promise<Metadata> {
  const { brand } = await params;
  const { name } = await load(brand);
  if (!name) return {};
  return {
    title: `${name} at Deed`,
    description: `${name} products, new and renewed, tested and in stock in Nairobi, with Deed warranty and repairs.`,
    alternates: { canonical: `/brands/${brand}` },
  };
}

type Show = "all" | "renewed" | "new" | string;

function matches(p: Product, show: Show): boolean {
  if (show === "all") return true;
  if (show === "renewed") return p.mode === "deed_renewed";
  if (show === "new") return p.mode === "new_stocked" || p.mode === "new_vendor";
  return p.categorySlug === show;
}

/** One brand's range across conditions and categories (A1.11). */
export default async function BrandPage({ params, searchParams }: PageProps<"/brands/[brand]">) {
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
    { key: "all", label: "All" },
    ...(hasRenewed ? [{ key: "renewed", label: "Renewed" }] : []),
    ...(hasNew && hasRenewed ? [{ key: "new", label: "New" }] : []),
    ...otherCategories.map(([slug, label]) => ({ key: slug, label })),
  ];
  const shown = sortProducts(products.filter((p) => matches(p, show)), "best", now);
  const kinds = [...new Set(products.map((p) => p.categoryName.toLowerCase().replace(/^(renewed|new) /, "")))].slice(0, 3).join(", ");

  return (
    <div className="container">
      <Breadcrumbs items={[{ name, href: `/brands/${brand}` }]} />
      <header className="page-head">
        <div>
          <p className="eyebrow">Brand</p>
          <h1 className="t-h1 page-head-title">{name} at Deed</h1>
          <p className="t-body2">
            {name} {kinds}
            {hasRenewed ? ", new and renewed," : ","} with Deed warranty and repairs.
          </p>
        </div>
      </header>
      {chips.length > 1 ? (
        <nav className="chips" aria-label="Show" style={{ marginBottom: 20 }}>
          {chips.map((c) => (
            <Link key={c.key} href={c.key === "all" ? `/brands/${brand}` : `/brands/${brand}?show=${c.key}`} className={`chip chip-sm${show === c.key ? " is-selected" : ""}`} aria-current={show === c.key ? "page" : undefined} scroll={false}>
              {c.label}
            </Link>
          ))}
        </nav>
      ) : null}
      <ProductGrid products={shown} now={now} />
      <JsonLd data={itemListLd(shown)} />
    </div>
  );
}
