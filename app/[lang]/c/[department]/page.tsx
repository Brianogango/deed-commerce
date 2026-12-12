import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Listing } from "@/components/Listing";
import { availability, oneCardPerModel } from "@/lib/catalog";
import { departmentPhoto } from "@/lib/home-photos";
import { getMenu, getProducts } from "@/lib/erp/client";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

export const revalidate = 3600;

export async function generateStaticParams() {
  const menu = await getMenu();
  return menu.departments.filter((d) => d.kind === "products").map((d) => ({ department: d.slug }));
}

async function load(slug: string) {
  const [menu, products] = await Promise.all([getMenu(), getProducts()]);
  const department = menu.departments.find((d) => d.slug === slug);
  return { department, products: products.filter((p) => p.departmentSlug === slug) };
}

export async function generateMetadata({ params }: PageProps<"/[lang]/c/[department]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  const { department } = await load((await params).department);
  if (!department) return {};
  return {
    title: t.listing.deptTitle(department.name),
    description: t.listing.deptDescription(department.name, department.blurb, department.count),
    ...pageMeta(lang, `/c/${department.slug}`),
  };
}

export default async function DepartmentPage({ params, searchParams }: PageProps<"/[lang]/c/[department]">) {
  const { t } = await pageLang(params);
  const { department: slug } = await params;
  const { department, products } = await load(slug);
  if (!department) notFound();
  if (department.kind === "services") redirect("/services");

  const sp = await searchParams;
  // Counted as the list shows them: one card per renewed model (oneCardPerModel).
  const cards = oneCardPerModel(products);
  const inStock = cards.filter((p) => availability(p).collectToday).length;

  return (
    <>
      <div className="container">
        <Breadcrumbs items={[{ name: department.name, href: `/c/${department.slug}` }]} />
      </div>
      <Listing
        title={department.name}
        subtitle={t.listing.deptSubtitle(cards.length, inStock, `${department.blurb.charAt(0).toLowerCase()}${department.blurb.slice(1)}`)}
        basePath={`/c/${department.slug}`}
        products={products}
        params={sp}
        categories={department.categories}
        noun={department.slug === "laptops" ? "laptops" : "products"}
        banner={departmentPhoto(department.slug, department.name)}
        now={Date.now()}
      />
    </>
  );
}
