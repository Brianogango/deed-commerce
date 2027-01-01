import { availability, batteryBand, BATTERY_BANDS, currentPrice, modelKey, productHref } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";
import { missingKeyboard } from "@/lib/listing-details";

/**
 * Landing pages for what people search for ("laptops under 30,000", "student laptops"). Everything they quote
 * (stock, prices, battery) is today's, from the ERP. A page with too little to show stays out of search
 * until there is stock (`enough`), so nobody arrives from Google at an empty shelf.
 */
export const LANDING_PATHS = ["/laptops-under-20000", "/laptops-under-30000", "/student-laptops", "/bulk-laptops", "/computer-shop-nairobi"] as const;
export type LandingPath = (typeof LANDING_PATHS)[number];

/** Fewer laptops than this on a shopping page and it isn't offered to search engines. */
const ENOUGH_LAPTOPS = 3;

const byPrice = (now?: number) => (a: Product, b: Product) => currentPrice(a, now) - currentPrice(b, now);

export const laptopsForSale = (products: Product[], now?: number): Product[] =>
  products.filter((p) => p.departmentSlug === "laptops" && availability(p).orderable && currentPrice(p, now) > 0).sort(byPrice(now));

export const renewedLaptops = (products: Product[], now?: number): Product[] => laptopsForSale(products, now).filter((p) => p.mode === "deed_renewed");

export const laptopsUpTo = (products: Product[], max: number, now?: number): Product[] => laptopsForSale(products, now).filter((p) => currentPrice(p, now) <= max);

/** The same laptops as the "Students" shortcut (lib/catalog studentLaptopsHref): up to 30,000 with a battery at 80% or more. A laptop with no keyboard isn't one to take to class. */
export const studentLaptops = (products: Product[], now?: number): Product[] =>
  laptopsUpTo(products, 30_000, now).filter((p) => p.unit && batteryBand(p.unit.passport.batteryHealthPct) !== BATTERY_BANDS[2] && !missingKeyboard(p.name));

export const modelCount = (list: Product[]): number => new Set(list.map(modelKey)).size;

export function landingInSearch(path: LandingPath, products: Product[], now?: number): boolean {
  const list = path === "/laptops-under-20000" ? laptopsUpTo(products, 20_000, now) : path === "/laptops-under-30000" ? laptopsUpTo(products, 30_000, now) : path === "/student-laptops" ? studentLaptops(products, now) : null;
  return !list || list.length >= ENOUGH_LAPTOPS;
}

export interface ModelRow {
  name: string;
  href: string;
  units: number;
  processor: string;
  memory: string;
  storage: string;
  grades: string;
  battery: string;
  from: number;
  to: number;
  noKeyboard: boolean;
}

const cell = (p: Product, label: string) => p.specs.find((s) => s.label === label)?.value ?? "";
const among = (list: Product[], label: string) => [...new Set(list.map((p) => cell(p, label)).filter(Boolean))].slice(0, 3).join(" / ") || "—";

/** One row per model, for the comparison table: lowest price first. */
export function modelRows(list: Product[], now?: number): ModelRow[] {
  const groups = new Map<string, Product[]>();
  for (const p of [...list].sort(byPrice(now))) groups.set(modelKey(p), [...(groups.get(modelKey(p)) ?? []), p]);
  return [...groups.values()].map((g) => {
    const prices = g.map((p) => currentPrice(p, now));
    const batteries = g.flatMap((p) => (p.unit ? [p.unit.passport.batteryHealthPct] : []));
    const [lo, hi] = [Math.min(...batteries), Math.max(...batteries)];
    return {
      name: g[0]!.name.split(/\s+[—–-]\s+/)[0]!.split(",")[0]!,
      href: productHref(g[0]!),
      units: g.length,
      processor: among(g, "Processor"),
      memory: among(g, "Memory"),
      storage: among(g, "Storage"),
      grades: [...new Set(g.flatMap((p) => (p.unit ? [p.unit.passport.grade] : [])))].sort().join(", ") || "New",
      battery: batteries.length ? (lo === hi ? `${lo}%` : `${lo}–${hi}%`) : "New",
      from: Math.min(...prices),
      to: Math.max(...prices),
      noKeyboard: g.some((p) => missingKeyboard(p.name)),
    };
  });
}
