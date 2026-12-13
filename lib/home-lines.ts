import { currentPrice, oneCardPerModel, sortProducts } from "@/lib/catalog";
import type { MenuDepartment, Product } from "@/lib/erp/types";
import { departmentKey } from "@/lib/home-photos";
import { departmentHref } from "@/lib/nav";

/**
 * The home page's aisles: every product line the store carries, one aisle each (power backup, monitors,
 * desktops, laptops, accessories…), so a shopper walks past the whole store.
 *
 * A line is found from the ERP's category (its slug and name), not its department: the ERP may file
 * UPSes under networking or monitors with desktops, and the shopper thinks in lines, not departments.
 * Lines are tried in order, so "Laptop accessories" is an accessory and "RAM and SSDs" is storage.
 * A category that fits none of them becomes a line of its own, under its own name.
 * Each line is shown as an aisle (scene photo, category chips and a moving row of product cards);
 * a line with only a couple of products shares the "Keep exploring" grid instead.
 */
export const LINE_KEYS = ["power", "monitors", "desktops", "laptops", "accessories", "storage", "printers", "networking", "cctv", "parts", "software"] as const;
export type LineKey = (typeof LINE_KEYS)[number];

const CATEGORY_LINES: [RegExp, LineKey][] = [
  [/\bups\b|power|backup|inverter|surge|stabili[sz]er|battery backup/i, "power"],
  [/monitor|display(?!port)/i, "monitors"],
  [/desktop|\bcpus?\b|tower|all[- ]in[- ]one|mini pc|workstation/i, "desktops"],
  [/\bram\b|ssd|memory|storage|hard (disk|drive)|\bhdd\b|flash/i, "storage"],
  [/accessor|mouse|mice|keyboard|bag|sleeve|headset|headphone|earbud|speaker|charger|batter|cable|adapter|dock|webcam/i, "accessories"],
  [/\bparts?\b|screen|hinge|motherboard/i, "parts"],
  [/print|scan|toner|\bink\b/i, "printers"],
  [/network|router|wi-?fi|switch|access point/i, "networking"],
  [/cctv|camera|security|surveillance/i, "cctv"],
  [/software|licen[cs]e|office|windows|antivirus/i, "software"],
  [/laptop|notebook|ultrabook|macbook|chromebook/i, "laptops"],
];

export interface HomeLine {
  /** A known line, or `cat:<category slug>` for a category that fits none. */
  key: LineKey | `cat:${string}`;
  /** Set for a category that fits no known line: its own name. */
  name?: string;
  /** The department most of the line is in (for its photo when the line has none of its own). */
  departmentSlug: string;
  /** Every orderable model in the line, best first (one card per renewed model). */
  products: Product[];
  /** The line's categories, busiest first, as chips. */
  categories: { slug: string; name: string; href: string; count: number }[];
  /** "Shop all": the category when the line is one category, else its department. */
  href: string;
  /** Its lowest price today. */
  from: number;
}

/** Products whose own name says what they are, whatever category the ERP filed them under (ink filed as a part). */
const NAME_LINES: [RegExp, LineKey][] = [[/\b(ink|toner|cartridge|drum unit)s?\b/i, "printers"]];

export function lineOf(p: Pick<Product, "categorySlug" | "categoryName" | "departmentSlug"> & { name?: string }, deptName = ""): LineKey | undefined {
  const byName = p.name ? NAME_LINES.find(([re]) => re.test(p.name!))?.[1] : undefined;
  if (byName) return byName;
  const text = `${p.categorySlug.replace(/-/g, " ")} ${p.categoryName}`;
  const byCategory = CATEGORY_LINES.find(([re]) => re.test(text))?.[1];
  if (byCategory) return byCategory;
  // A category the ERP named only by brand or model ("ThinkPad"): its department says what it is.
  const dept = departmentKey(p.departmentSlug, deptName);
  return dept === "laptops" ? "laptops" : dept === "power" ? "power" : undefined;
}

/** Every line with something orderable in it, in the order above (then the biggest of the rest first). */
export function homeLines(sellable: Product[], departments: MenuDepartment[], now: number): HomeLine[] {
  const deptBySlug = new Map(departments.map((d) => [d.slug, d]));
  const groups = new Map<HomeLine["key"], { name?: string; list: Product[] }>();
  for (const p of sellable) {
    const dept = deptBySlug.get(p.departmentSlug);
    if (dept?.kind === "services") continue;
    const known = lineOf(p, dept?.name);
    const key: HomeLine["key"] = known ?? `cat:${p.categorySlug}`;
    const g = groups.get(key) ?? { name: known ? undefined : p.categoryName, list: [] };
    g.list.push(p);
    groups.set(key, g);
  }
  const rank = (k: HomeLine["key"]) => {
    const i = LINE_KEYS.indexOf(k as LineKey);
    return i < 0 ? LINE_KEYS.length : i;
  };
  return [...groups]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].list.length - a[1].list.length)
    .map(([key, g]): HomeLine => {
      const products = sortProducts(oneCardPerModel(g.list, now), "best", now);
      const cats = new Map<string, HomeLine["categories"][number]>();
      for (const p of products) {
        const id = `${p.departmentSlug}/${p.categorySlug}`;
        const c = cats.get(id) ?? { slug: p.categorySlug, name: p.categoryName, href: categoryHref(p, deptBySlug), count: 0 };
        c.count++;
        cats.set(id, c);
      }
      const categories = [...cats.values()].sort((a, b) => b.count - a.count);
      return {
        key,
        name: g.name,
        departmentSlug: topDepartment(g.list),
        products,
        categories,
        href: lineHref(g.list, categories, deptBySlug),
        from: Math.min(...products.map((p) => currentPrice(p, now))),
      };
    });
}

function topDepartment(list: Product[]): string {
  const counts = list.reduce((m, p) => m.set(p.departmentSlug, (m.get(p.departmentSlug) ?? 0) + 1), new Map<string, number>());
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

/**
 * A category's page. A product whose department isn't in the shop menu (an ERP catch-all such as "other")
 * has no department page, so its link searches for the category instead of leading to a 404.
 */
function categoryHref(p: Product, depts: Map<string, MenuDepartment>): string {
  const dept = depts.get(p.departmentSlug);
  if (!dept) return `/search?q=${encodeURIComponent(p.categoryName)}`;
  return `${departmentHref(p.departmentSlug, dept.kind)}?category=${encodeURIComponent(p.categorySlug)}`;
}

function lineHref(list: Product[], categories: HomeLine["categories"], depts: Map<string, MenuDepartment>): string {
  const only = categories.length === 1 ? categories[0] : undefined;
  if (only) return only.href;
  const top = topDepartment(list);
  const dept = depts.get(top);
  if (!dept) return categories[0]?.href ?? "/search";
  return departmentHref(top, dept.kind);
}
