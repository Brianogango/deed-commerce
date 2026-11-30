import type { ReactNode } from "react";

import { availability, currentPrice } from "../catalog";
import type { Product } from "../erp/types";

/**
 * Answer pages and buying guides (Phase 4, §17). Each answers one real
 * question in its first paragraph, then explains. Prices, stock and test
 * results come from the live catalogue at render time, so a guide never
 * quotes a price that isn't today's; anything Deed hasn't published (an
 * installation price, say) is a quote request, never a guess.
 *
 * TODO(content): the monthly content calendar (§18.5) adds guides here; the
 * wording of these first five should be reviewed by Deed.
 */

export interface GuideCtx {
  products: Product[];
  now: number;
}

export interface Guide {
  slug: string;
  /** <title> and card title. */
  title: string;
  /** The question, as people ask it; the page's H1. */
  question: string;
  description: string;
  topic: "Laptops" | "Business" | "Security" | "Renewed";
  /** When the wording last changed (the page shows the later of this and the catalogue's update). */
  updated: string;
  answer: (c: GuideCtx) => ReactNode;
  body: (c: GuideCtx) => ReactNode;
  picks?: (c: GuideCtx) => Product[];
  picksTitle?: string;
  faqs: (c: GuideCtx) => { q: string; a: string }[];
  cta?: { label: string; href: string };
}

export const inStock = (c: GuideCtx, dept?: string) => c.products.filter((p) => availability(p).orderable && (!dept || p.departmentSlug === dept) && (p.mode === "deed_renewed" || p.mode === "new_stocked"));
export const byPrice = (c: GuideCtx) => (a: Product, b: Product) => currentPrice(a, c.now) - currentPrice(b, c.now);
export const model = (p: Product) => p.name.split(" — ")[0]!;
export const spec = (p: Product, label: string) => p.specs.find((s) => s.label === label)?.value ?? "—";
