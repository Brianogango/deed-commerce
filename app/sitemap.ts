import { connection } from "next/server";
import { hasBrand } from "@/lib/erp/from-erp";
import type { MetadataRoute } from "next";

import { availability, modelPage, productHref } from "@/lib/catalog";
import { getMenu, getProducts } from "@/lib/erp/client";
import { LANDING_PATHS, landingInSearch } from "@/lib/landing";
import { SERVICE_PAGES } from "@/lib/services";
import { allGuides } from "@/lib/store-content";
import { isTranslated, localePath } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { isStandin } from "@/lib/standin";


/** Sitemap with real update dates from the ERP (§17). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Made on request, not at build, so the build needs no ERP; the catalogue fetch itself stays cached for an hour (lib/erp/client).
  await connection();
  const [products, menu] = await Promise.all([getProducts(), getMenu()]);
  const newest = products.reduce((d, p) => (p.updatedAt > d ? p.updatedAt : d), "1970-01-01T00:00:00Z");
  const lastModified = new Date(newest);

  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified, changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/deals"), lastModified, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/renewed"), lastModified, changeFrequency: "daily", priority: 0.8 },
    ...LANDING_PATHS.filter((path) => landingInSearch(path, products)).map((path) => ({ url: absoluteUrl(path), lastModified, changeFrequency: "daily" as const, priority: 0.8 })),
    { url: absoluteUrl("/services"), changeFrequency: "monthly", priority: 0.7 },
    ...SERVICE_PAGES.map((s) => ({ url: absoluteUrl(`/services/${s.slug}`), changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: absoluteUrl("/business"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/repairs"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/repairs/track"), changeFrequency: "yearly", priority: 0.4 },
    { url: absoluteUrl("/warranty"), changeFrequency: "yearly", priority: 0.5 },
    { url: absoluteUrl("/parts"), changeFrequency: "weekly", priority: 0.6 },
    { url: absoluteUrl("/ai"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/xpress"), changeFrequency: "weekly", priority: 0.5 },
    { url: absoluteUrl("/xpress/apply"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/help"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/help/grades"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/guides"), changeFrequency: "weekly", priority: 0.6 },
    // Guides quote today's prices, so they change when the catalogue does.
    ...(await allGuides()).map((g) => ({ url: absoluteUrl(`/guides/${g.slug}`), lastModified: new Date(newest > g.updated ? newest : g.updated), changeFrequency: "daily" as const, priority: 0.7 })),
  ];

  for (const d of menu.departments) {
    if (d.kind !== "products") continue;
    const inDept = products.filter((p) => p.departmentSlug === d.slug);
    const updated = inDept.reduce((x, p) => (p.updatedAt > x ? p.updatedAt : x), "1970-01-01T00:00:00Z");
    pages.push({ url: absoluteUrl(`/c/${d.slug}`), lastModified: new Date(updated), changeFrequency: "daily", priority: 0.8 });
  }

  for (const brand of new Set(products.filter(hasBrand).map((p) => p.brandSlug))) {
    pages.push({ url: absoluteUrl(`/brands/${brand}`), changeFrequency: "weekly", priority: 0.5 });
  }

  for (const p of products) {
    // A sold renewed unit's page stays up (it shows similar units) but leaves the sitemap.
    if (p.mode === "deed_renewed" && !availability(p).orderable) continue;
    // One page per renewed model: the others point to it as canonical, so only it is listed.
    if (p.mode === "deed_renewed" && modelPage(p, products).id !== p.id) continue;
    // The product's own photos (not illustrations), so they can show in Google Images and Shopping.
    const images = p.images.filter((i) => !isStandin(i)).map((i) => (/^https?:\/\//.test(i.url) ? i.url : absoluteUrl(i.url)));
    pages.push({ url: absoluteUrl(productHref(p)), lastModified: new Date(p.updatedAt), changeFrequency: "daily", priority: 0.7, ...(images.length ? { images } : {}) });
  }
  // Kiswahili (Phase 4): translated pages also live under /sw, and both copies point at each other.
  const out: MetadataRoute.Sitemap = [];
  for (const p of pages) {
    const path = new URL(p.url).pathname;
    if (!isTranslated(path)) {
      out.push(p);
      continue;
    }
    const languages = { "en-KE": p.url, "sw-KE": absoluteUrl(localePath("sw", path)) };
    out.push({ ...p, alternates: { languages } });
    out.push({ ...p, url: languages["sw-KE"], priority: (p.priority ?? 0.5) * 0.8, alternates: { languages } });
  }
  return out;
}
