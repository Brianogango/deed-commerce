import "server-only";

import { db } from "@/lib/db";

/**
 * Searches that found nothing (ERP: E-commerce › Catalogue › Searches). One row per wording,
 * counted. Nothing about the shopper is kept: not who searched, nor from where.
 */

/** The wording to count: lower-case, single spaces, 80 characters; digit runs of 7+ masked (phone and ID numbers). */
export function missKey(q: string): string | null {
  const k = q.toLowerCase().replace(/\d{7,}/g, "#").replace(/\s+/g, " ").trim().slice(0, 80);
  if (k.length < 2) return null;
  // An email address is somebody's, not a product.
  if (/\S+@\S+\.\S+/.test(k)) return null;
  // The site's own search template (/search?q={search_term_string}, in the page's structured data),
  // fetched as written by crawlers: nobody typed it.
  if (/[{}]/.test(k)) return null;
  return k;
}

export async function recordSearchMiss(q: string): Promise<void> {
  const query = missKey(q);
  if (!query) return;
  await db.searchMiss.upsert({ where: { query }, create: { query }, update: { count: { increment: 1 }, lastAt: new Date() } });
}

/** Most-searched first, within the last `days`. */
export async function listSearchMisses(days = 30, limit = 200) {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await db.searchMiss.findMany({ where: { lastAt: { gte: since } }, orderBy: [{ count: "desc" }, { lastAt: "desc" }], take: limit });
  return rows.map((r) => ({ query: r.query, count: r.count, firstAt: r.firstAt.toISOString(), lastAt: r.lastAt.toISOString() }));
}
