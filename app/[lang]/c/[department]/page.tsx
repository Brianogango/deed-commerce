import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Listing } from "@/components/Listing";
import { availability, isSoldOut, oneCardPerModel } from "@/lib/catalog";
import { departmentPhoto } from "@/lib/home-photos";
import { getMenu, getProducts } from "@/lib/erp/client";
import type { MenuCategory, MenuDepartment } from "@/lib/erp/types";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

export const revalidate = 3600;

export async function generateStaticParams() {
  const menu = await getMenu();
  return menu.departments.filter((d) => d.kind === "products").map((d) => ({ department: d.slug }));
}

/**
 * The department, or for products the ERP filed under a category no menu department holds (they get the
 * slug "other"), a department made from those products, so "See all" on the home page never leads to a 404.
 */
async function load(slug: string, name: string) {
  const [menu, products] = await Promise.all([getMenu(), getProducts()]);
  const inDept = products.filter((p) => p.departmentSlug === slug);
  const found = menu.departments.find((d) => d.slug === slug);
  if (found || !inDept.length) return { department: found, products: inDept };
  const cats = new Map<string, MenuCategory>();
  for (const p of inDept) {
    const c = cats.get(p.categorySlug) ?? { slug: p.categorySlug, name: p.categoryName, count: 0 };
    c.count++;
    cats.set(p.categorySlug, c);
  }
  const categories = [...cats.values()].sort((a, b) => b.count - a.count);
  const department: MenuDepartment = {
    slug,
    name,
    navLabel: name,
    inBar: false,
    groups: [],
    icon: "box-open",
    kind: "products",
    blurb: categories.slice(0, 3).map((c) => c.name).join(", "),
    count: inDept.length,
    categories,
  };
  return { department, products: inDept };
}

export async function generateMetadata({ params }: PageProps<"/[lang]/c/[department]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  const { department } = await load((await params).department, t.chrome.moreFromDeed);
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
  const { department, products } = await load(slug, t.chrome.moreFromDeed);
  if (!department) notFound();
  if (department.kind === "services") redirect("/services");

  const sp = await searchParams;
  // Counted as the list shows them: one card per renewed model (oneCardPerModel), sold-out ones left out as the list leaves them out.
  const cards = oneCardPerModel(products.filter((p) => !isSoldOut(p)));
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
