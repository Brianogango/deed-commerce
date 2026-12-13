import { availability, currentPrice } from "@/lib/catalog";
import type { MenuDepartment, Product } from "@/lib/erp/types";

/**
 * What fills out a department's menu panel beyond the ERP's headings and links,
 * read from the catalogue the store already has (never invented):
 * a photo and a "from" price for each group, the brands the department sells,
 * and one top pick. The ERP stays the source: prices, stock, photos and brands
 * are the products' own.
 */

const slugOf = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface GroupExtra {
  /** The categories behind the heading (its links, or the heading's own category when it stands alone). */
  categorySlugs: string[];
  /** A product to show the group's photo from: one with a real photo, in stock first. */
  photo?: Product;
  /** Lowest price today among what can be ordered, whole KES. */
  fromPrice?: number;
}

export interface BrandExtra {
  name: string;
  count: number;
  /** Logo from the ERP (Inventory → Brands), absolute; absent without one. */
  logo?: string;
}

export interface DepartmentExtras {
  groups: GroupExtra[];
  brands: BrandExtra[];
  /** The department's best seller this week that can be ordered, else its best-value in-stock product. */
  topPick?: Product;
}

const orderable = (p: Product) => availability(p).orderable;

/** In stock (collect today) first, then with a real photo, then cheapest. */
function photoRank(a: Product, b: Product, now: number): number {
  const s = (p: Product) => (availability(p).collectToday ? 0 : 1) + (p.images.length ? 0 : 2);
  return s(a) - s(b) || currentPrice(a, now) - currentPrice(b, now);
}

export function departmentExtras(d: MenuDepartment, products: Product[], now: number): DepartmentExtras {
  const inDept = products.filter((p) => p.departmentSlug === d.slug);
  const forSale = inDept.filter(orderable);

  const groups = d.groups.map((g) => {
    // A heading alone has no links: its own category is the one named like it (the ERP leaves the list empty).
    const categorySlugs = g.categories.length ? g.categories.map((c) => c.slug) : [slugOf(g.name)];
    const inGroup = forSale.filter((p) => categorySlugs.includes(p.categorySlug));
    const photo = [...inGroup].sort((a, b) => photoRank(a, b, now))[0];
    const prices = inGroup.map((p) => currentPrice(p, now)).filter((x) => x > 0);
    return { categorySlugs, ...(photo ? { photo } : {}), ...(prices.length ? { fromPrice: Math.min(...prices) } : {}) };
  });

  // Brands: the ERP's list (with logos) when it sends one, else counted from the catalogue.
  let brands: BrandExtra[];
  if (d.brands?.length) brands = d.brands.map((b) => ({ name: b.name, count: b.count, ...(b.logo ? { logo: b.logo } : {}) }));
  else {
    const counts = new Map<string, number>();
    for (const p of forSale) if (p.brand) counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
    brands = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([name, count]) => ({ name, count }));
  }

  // Lead with the department's main line (its first group) when it has something to sell: a printer, not its ink.
  const lead = groups[0]?.categorySlugs ?? [];
  const leadForSale = forSale.filter((p) => lead.includes(p.categorySlug));
  const pool = leadForSale.length ? leadForSale : forSale;
  const sellers = pool.filter((p) => (p.soldLast7Days ?? 0) > 0).sort((a, b) => (b.soldLast7Days ?? 0) - (a.soldLast7Days ?? 0));
  const withPhoto = pool.filter((p) => p.images.length);
  const topPick =
    sellers.find((p) => p.images.length) ??
    sellers[0] ??
    [...withPhoto].sort((a, b) => photoRank(a, b, now))[0] ??
    [...pool].sort((a, b) => photoRank(a, b, now))[0];

  return { groups, brands, ...(topPick ? { topPick } : {}) };
}
