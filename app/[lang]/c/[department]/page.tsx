import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { Listing } from "@/components/Listing";
import { availability, isSoldOut, oneCardPerModel } from "@/lib/catalog";
import { departmentPhoto } from "@/lib/home-photos";
import { getMenu, getProducts } from "@/lib/erp/client";
import type { MenuCategory, MenuDepartment } from "@/lib/erp/types";
import { type LineKey, lineOf } from "@/lib/home-lines";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { whatsappLink } from "@/lib/site";

export const revalidate = 3600;

/** Store departments by address, and the product lines (lib/home-lines.ts) that fill them when the ERP menu doesn't list one. */
const STORE_DEPARTMENTS: Record<string, { name: string; lines: LineKey[] }> = {
  laptops: { name: "Laptops", lines: ["laptops"] },
  "desktops-monitors": { name: "Desktops & monitors", lines: ["desktops", "monitors"] },
  "printers-scanners": { name: "Printers & scanners", lines: ["printers"] },
  "cctv-security": { name: "CCTV & security", lines: ["cctv"] },
  networking: { name: "Networking", lines: ["networking"] },
  software: { name: "Software", lines: ["software"] },
  "parts-accessories": { name: "Parts & accessories", lines: ["accessories", "parts", "storage"] },
  power: { name: "Power backup", lines: ["power"] },
};

/**
 * Every department a link can lead to: the ERP menu's, the store's own (CCTV and the rest, even when the menu
 * doesn't list them yet) and "other" (products filed under a category no department holds). The [lang] layout
 * allows no addresses beyond these (dynamicParams = false), so a department missing here would be a 404.
 */
export async function generateStaticParams() {
  const [menu, products] = await Promise.all([getMenu(), getProducts()]);
  const slugs = new Set([
    ...menu.departments.filter((d) => d.kind === "products").map((d) => d.slug),
    ...Object.keys(STORE_DEPARTMENTS),
    ...products.map((p) => p.departmentSlug),
  ]);
  return [...slugs].map((department) => ({ department }));
}

/**
 * The department, or for products the ERP filed under a category no menu department holds (they get the
 * slug "other"), a department made from those products, so "See all" on the home page never leads to a 404.
 */
async function load(slug: string, fallbackName: string) {
  let name = fallbackName;
  const [menu, products] = await Promise.all([getMenu(), getProducts()]);
  let inDept = products.filter((p) => p.departmentSlug === slug);
  const found = menu.departments.find((d) => d.slug === slug);
  if (found) return { department: found, products: inDept };
  const known = STORE_DEPARTMENTS[slug];
  if (!inDept.length && known) {
    // The ERP files these products elsewhere (cameras under networking, say): gather them by what they are.
    const deptNames = new Map(menu.departments.map((d) => [d.slug, d.name]));
    inDept = products.filter((p) => {
      const line = lineOf(p, deptNames.get(p.departmentSlug));
      return line !== undefined && known.lines.includes(line);
    });
  }
  if (!inDept.length && !known) return { department: undefined, products: inDept };
  if (known) name = known.name;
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
    blurb: categories.slice(0, 3).map((c) => c.name).join(", ") || name,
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
  // "Tested renewed and new…" reads on after the counts in lower case; an initialism ("UPS") keeps its capitals.
  const blurb = /^[A-Z][a-z]/.test(department.blurb) ? `${department.blurb.charAt(0).toLowerCase()}${department.blurb.slice(1)}` : department.blurb;

  return (
    <>
      <div className="container">
        <Breadcrumbs items={[{ name: department.name, href: `/c/${department.slug}` }]} />
      </div>
      <Listing
        title={department.name}
        subtitle={t.listing.deptSubtitle(cards.length, inStock, blurb)}
        subtitleFor={(shown, ready) => t.listing.deptSubtitle(shown, ready, blurb)}
        basePath={`/c/${department.slug}`}
        products={products}
        params={sp}
        categories={department.categories}
        noun={department.slug === "laptops" ? "laptops" : "products"}
        banner={departmentPhoto(department.slug, department.name)}
        now={Date.now()}
        empty={
          <div className="state">
            <h2 className="t-h3">{t.listing.deptEmpty(department.name)}</h2>
            <p>{t.listing.deptEmptyText}</p>
            <a className="btn btn-secondary" href={whatsappLink(t.pages.lookingFor(department.name))}>
              <Icon name="whatsapp" /> {t.pages.askWhatsapp}
            </a>
          </div>
        }
      />
    </>
  );
}
