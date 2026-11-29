import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Listing } from "@/components/Listing";
import { getProducts } from "@/lib/erp/client";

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
  const { name } = await load((await params).brand);
  if (!name) return {};
  return {
    title: `${name} at Deed`,
    description: `${name} renewed and new, tested and in stock in Nairobi. Prices in KES with VAT.`,
    alternates: { canonical: `/brands/${(await params).brand}` },
  };
}

/** One brand's range across conditions and categories (A1.11). */
export default async function BrandPage({ params, searchParams }: PageProps<"/brands/[brand]">) {
  const { brand } = await params;
  const { name, products } = await load(brand);
  if (!name) notFound();
  return (
    <>
      <div className="container">
        <Breadcrumbs items={[{ name, href: `/brands/${brand}` }]} />
      </div>
      <Listing title={name} subtitle={`${products.length} ${name} products, renewed and new`} basePath={`/brands/${brand}`} products={products} params={await searchParams} hideBrand now={Date.now()} />
    </>
  );
}
