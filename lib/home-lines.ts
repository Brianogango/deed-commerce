import { oneCardPerModel, sortProducts } from "@/lib/catalog";
import type { MenuDepartment, Product } from "@/lib/erp/types";
import { departmentKey } from "@/lib/home-photos";
import { departmentHref } from "@/lib/nav";

/**
 * The home page's moving rows: a sample of every product line the store carries, one row each
 * (power backup, monitors, desktops, laptops, accessories…), so a shopper sees the whole store at a glance.
 *
 * A line is found from the ERP's category (its slug and name), not its department: the ERP may file
 * UPSes under networking or monitors with desktops, and the shopper thinks in lines, not departments.
 * Lines are tried in order, so "Laptop accessories" is an accessory and "RAM and SSDs" is storage.
 * A category that fits none of them becomes a line of its own, under its own name.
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
  /** A known line, `cat:<category slug>` for a category that fits none, or "more" for the small lines put together. */
  key: LineKey | `cat:${string}` | "more";
  /** Set for a category that fits no known line: its own name. */
  name?: string;
  products: Product[];
  /** Every model in the line, not just the ones on the row. */
  count: number;
  /** "See all": the category when the line is one category, else its department ("" for the mixed row, which has none). */
  href: string;
}

export function lineOf(p: Pick<Product, "categorySlug" | "categoryName" | "departmentSlug">, deptName = ""): LineKey | undefined {
  const text = `${p.categorySlug.replace(/-/g, " ")} ${p.categoryName}`;
  const byCategory = CATEGORY_LINES.find(([re]) => re.test(text))?.[1];
  if (byCategory) return byCategory;
  // A category the ERP named only by brand or model ("ThinkPad"): its department says what it is.
  const dept = departmentKey(p.departmentSlug, deptName);
  return dept === "laptops" ? "laptops" : dept === "power" ? "power" : undefined;
}

/**
 * Every line with something orderable in it, in the order above, each with up to `size` models (best first).
 * A line needs `minRow` models for a row of its own, and there are at most `maxRows` such rows; the rest
 * share one last row ("more"), taking turns, so a line with one product still shows it without a near-empty row.
 */
export function homeLines(sellable: Product[], departments: MenuDepartment[], now: number, { size = 12, minRow = 3, maxRows = 6 } = {}): HomeLine[] {
  const deptByslug = new Map(departments.map((d) => [d.slug, d]));
  const groups = new Map<HomeLine["key"], { name?: string; list: Product[] }>();
  for (const p of sellable) {
    const dept = deptByslug.get(p.departmentSlug);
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
  const lines = [...groups]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].list.length - a[1].list.length)
    .map(([key, g]): HomeLine => {
      const all = sortProducts(oneCardPerModel(g.list, now), "best", now);
      return { key, name: g.name, products: all.slice(0, size), count: all.length, href: lineHref(g.list, deptByslug) };
    });
  const own: HomeLine[] = [];
  const rest: HomeLine[] = [];
  for (const l of lines) (l.count >= minRow && own.length < maxRows ? own : rest).push(l);
  if (!rest.length) return own;
  if (rest.length === 1 && rest[0]) return [...own, rest[0]];
  const mixed: Product[] = [];
  for (let i = 0; mixed.length < size && rest.some((l) => l.products[i]); i++) {
    for (const l of rest) {
      const p = l.products[i];
      if (p && mixed.length < size) mixed.push(p);
    }
  }
  return [...own, { key: "more", products: mixed, count: rest.reduce((n, l) => n + l.count, 0), href: "" }];
}

function lineHref(list: Product[], depts: Map<string, MenuDepartment>): string {
  const cats = new Set(list.map((p) => `${p.departmentSlug}/${p.categorySlug}`));
  const deptSlugs = new Set(list.map((p) => p.departmentSlug));
  const first = list[0];
  if (!first) return "/search";
  if (cats.size === 1) return `${departmentHref(first.departmentSlug, "products")}?category=${encodeURIComponent(first.categorySlug)}`;
  if (deptSlugs.size === 1) return departmentHref(first.departmentSlug, depts.get(first.departmentSlug)?.kind ?? "products");
  // Spread over departments: the department holding most of them.
  const top = [...list.reduce((m, p) => m.set(p.departmentSlug, (m.get(p.departmentSlug) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])[0]?.[0];
  return departmentHref(top ?? first.departmentSlug, "products");
}
