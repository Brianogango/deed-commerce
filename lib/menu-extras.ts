import { availability, currentPrice, isRealBrand, oneCardPerModel } from "@/lib/catalog";
import { kindHref, kindOf } from "@/lib/kinds";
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
  /** What can be bought in the group now (in stock or orderable). */
  count: number;
  /** The categories behind the heading (its links, or the heading's own category when it stands alone). */
  categorySlugs: string[];
  /** A product to show the group's photo from: one with a real photo, in stock first. */
  photo?: Product;
  /** Lowest price today among what can be ordered, whole KES. */
  fromPrice?: number;
  /** The types of item in the group that can be bought now, most first. Empty when there are fewer than two. */
  kinds: KindExtra[];
}

/** A type of item in the department (lib/kinds.ts): "Access points", "Toner". */
export interface KindExtra {
  name: string;
  count: number;
  href: string;
  photo?: Product;
  fromPrice?: number;
}

export interface BrandExtra {
  name: string;
  count: number;
  /** Logo from the ERP (Inventory → Brands), absolute; absent without one. */
  logo?: string;
}

export interface Shortcut {
  /** The band's bounds in KES (either open); the menu words them ("Under KES 30k"). */
  min?: number;
  max?: number;
  href: string;
}

export interface DepartmentExtras {
  /** Price ranges that split what is for sale into useful bands, from its own prices. */
  budgets: Shortcut[];
  /** What can be bought in the department now: the ERP's own count includes sold-out units. */
  count: number;
  /** The same per category slug, for the menu's links. */
  categoryCounts: Record<string, number>;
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
  // Counted like the department page: one per model, so "17 available" reads the same in the menu and on the page.
  const cards = oneCardPerModel(forSale, now);

  const kindsIn = (list: Product[], href: (kind: string) => string): KindExtra[] => {
    const by = new Map<string, Product[]>();
    for (const p of list) {
      const k = kindOf(p);
      if (k) by.set(k, [...(by.get(k) ?? []), p]);
    }
    if (by.size < 2) return [];
    return [...by.entries()]
      .map(([name, ps]) => {
        const prices = ps.map((p) => currentPrice(p, now)).filter((x) => x > 0);
        return { name, count: ps.length, href: href(name), photo: [...ps].sort((a, b) => photoRank(a, b, now))[0], ...(prices.length ? { fromPrice: Math.min(...prices) } : {}) };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };

  const groups = d.groups.map((g) => {
    // A heading alone has no links: its own category is the one named like it (the ERP leaves the list empty).
    const categorySlugs = g.categories.length ? g.categories.map((c) => c.slug) : [slugOf(g.name)];
    const inGroup = forSale.filter((p) => categorySlugs.includes(p.categorySlug));
    const photo = [...inGroup].sort((a, b) => photoRank(a, b, now))[0];
    const prices = inGroup.map((p) => currentPrice(p, now)).filter((x) => x > 0);
    const inCards = cards.filter((p) => categorySlugs.includes(p.categorySlug));
    // A heading with one category says nothing more than its own name: its types are the useful links.
    const only = categorySlugs.length === 1 && cards.some((p) => !categorySlugs.includes(p.categorySlug)) ? categorySlugs[0] : undefined;
    return { count: inCards.length, categorySlugs, kinds: kindsIn(inCards, (k) => kindHref(d.slug, k, only)), ...(photo ? { photo } : {}), ...(prices.length ? { fromPrice: Math.min(...prices) } : {}) };
  });

  // Brands: the ERP's list (with logos) when it sends one, else counted from the catalogue.
  let brands: BrandExtra[];
  // Counts are what can be bought now, like the department's; the ERP's list gives the order and logos.
  const forSaleOf = (brand: string) => cards.filter((p) => p.brand.toLowerCase() === brand.toLowerCase()).length;
  if (d.brands?.length) brands = d.brands.map((b) => ({ name: b.name, count: forSaleOf(b.name), ...(b.logo ? { logo: b.logo } : {}) })).filter((b) => b.count > 0 && isRealBrand(b.name));
  else {
    const counts = new Map<string, number>();
    for (const p of cards) if (isRealBrand(p.brand)) counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
    brands = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([name, count]) => ({ name, count }));
  }

  // Lead with the department's main line (its first group) when it has something to sell: a printer, not its ink.
  const lead = groups[0]?.categorySlugs ?? [];
  const leadForSale = forSale.filter((p) => lead.includes(p.categorySlug));
  const pool = leadForSale.length ? leadForSale : forSale;
  const sellers = pool.filter((p) => (p.soldLast7Days ?? 0) > 0).sort((a, b) => (b.soldLast7Days ?? 0) - (a.soldLast7Days ?? 0));
  // No sales yet: a product worth leading with, not simply the cheapest (a 4 GB laptop): on a deal first,
  // then with a real photo, in stock, the better build (memory), and only then the lower price.
  const memoryGb = (p: Product) => Number(String(p.attributes.memory ?? "").match(/(\d+)\s*GB/i)?.[1] ?? 0);
  const pickScore = (p: Product) =>
    (p.campaign ? 8 : 0) + (p.images.length ? 4 : 0) + (availability(p).collectToday ? 2 : 0) + Math.min(memoryGb(p), 16) / 8;
  const topPick =
    sellers.find((p) => p.images.length) ??
    sellers[0] ??
    [...pool].sort((a, b) => pickScore(b) - pickScore(a) || currentPrice(a, now) - currentPrice(b, now))[0];

  const categoryCounts: Record<string, number> = {};
  for (const p of cards) categoryCounts[p.categorySlug] = (categoryCounts[p.categorySlug] ?? 0) + 1;
  return { count: cards.length, categoryCounts, budgets: budgetBands(d.slug, cards.map((p) => currentPrice(p, now))), groups, brands, ...(topPick ? { topPick } : {}) };
}

const STEPS = [5_000, 10_000, 20_000, 30_000, 50_000, 80_000, 120_000, 200_000, 400_000];
/** 30000 → "30k". */
export const kShort = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

/**
 * Two to four price bands, each with something in it, from round numbers that split the department's own
 * prices (Under KES 20k · KES 20k–50k · Over KES 50k), each linking to the department filtered by price.
 */
export function budgetBands(slug: string, prices: number[]): Shortcut[] {
  const ps = prices.filter((p) => p > 0).sort((a, b) => a - b);
  if (ps.length < 4) return [];
  const q = (f: number) => ps[Math.min(ps.length - 1, Math.floor(ps.length * f))]!;
  const near = (v: number) => STEPS.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), STEPS[0]!);
  const cuts = [...new Set([near(q(0.33)), near(q(0.66))])].filter((c) => c > ps[0]! && c < ps[ps.length - 1]!);
  if (!cuts.length) return [];
  const href = (min?: number, max?: number) => `/c/${slug}?${[min ? `min=${min}` : "", max ? `max=${max}` : ""].filter(Boolean).join("&")}`;
  const bands: Shortcut[] = [{ max: cuts[0], href: href(undefined, cuts[0]) }];
  for (let i = 1; i < cuts.length; i++) bands.push({ min: cuts[i - 1], max: cuts[i], href: href(cuts[i - 1], cuts[i]) });
  bands.push({ min: cuts[cuts.length - 1], href: href(cuts[cuts.length - 1]) });
  return bands;
}
