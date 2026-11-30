import type { MetadataRoute } from "next";

import { availability, productHref } from "@/lib/catalog";
import { getMenu, getProducts } from "@/lib/erp/client";
import { GUIDES } from "@/lib/guides/content";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 3600;

/** Sitemap with real update dates from the ERP (§17). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, menu] = await Promise.all([getProducts(), getMenu()]);
  const newest = products.reduce((d, p) => (p.updatedAt > d ? p.updatedAt : d), "1970-01-01T00:00:00Z");
  const lastModified = new Date(newest);

  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified, changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/deals"), lastModified, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/services"), changeFrequency: "monthly", priority: 0.7 },
    { url: absoluteUrl("/business"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/help"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/help/grades"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/guides"), changeFrequency: "weekly", priority: 0.6 },
    // Guides quote today's prices, so they change when the catalogue does.
    ...GUIDES.map((g) => ({ url: absoluteUrl(`/guides/${g.slug}`), lastModified: new Date(newest > g.updated ? newest : g.updated), changeFrequency: "daily" as const, priority: 0.7 })),
  ];

  for (const d of menu.departments) {
    if (d.kind !== "products") continue;
    const inDept = products.filter((p) => p.departmentSlug === d.slug);
    const updated = inDept.reduce((x, p) => (p.updatedAt > x ? p.updatedAt : x), "1970-01-01T00:00:00Z");
    pages.push({ url: absoluteUrl(`/c/${d.slug}`), lastModified: new Date(updated), changeFrequency: "daily", priority: 0.8 });
  }

  for (const brand of new Set(products.map((p) => p.brandSlug))) {
    pages.push({ url: absoluteUrl(`/brands/${brand}`), changeFrequency: "weekly", priority: 0.5 });
  }

  for (const p of products) {
    // A sold renewed unit's page stays up (it shows similar units) but leaves the sitemap.
    if (p.mode === "deed_renewed" && !availability(p).orderable) continue;
    pages.push({ url: absoluteUrl(productHref(p)), lastModified: new Date(p.updatedAt), changeFrequency: "daily", priority: 0.7 });
  }
  return pages;
}
