import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ChromeMotion } from "@/components/ChromeMotion";
import { CollectionHoursProvider } from "@/components/CollectionHoursProvider";
import { CompareBar } from "@/components/compare/CompareBar";
import { JsonLd } from "@/components/JsonLd";
import { LangProvider } from "@/components/LangProvider";
import { NavProgress } from "@/components/NavProgress";
import { RememberLang } from "@/components/RememberLang";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { asLang, DEFAULT_SHARE_IMAGE, dict, LANGS } from "@/lib/i18n";
import { setRequestLang } from "@/lib/i18n/request";
import { assertLaunchSettings } from "@/lib/site";
import { loadStoreProfile } from "@/lib/store-profile";
import { getLocations } from "@/lib/erp/client";
import { collectCutoff, storeHolidays } from "@/lib/hours";
import { organizationLd, websiteLd } from "@/lib/structured-data";

// No store page is made at build time: each is made on its first visit and then cached like any other
// (the pages' own revalidate). A build that made them all at once asked the ERP for the catalogue
// hundreds of times in a minute and failed on its rate limit and timeouts; the build now needs no ERP.
export function generateStaticParams() {
  return [];
}
export const dynamicParams = true;
// Catalogue and content pages (home, departments, products, deals, guides, help) are made once and then
// served from the cache to every visitor: nothing on them depends on who is looking (the header's cart
// count and sign-in state are fetched by the browser from /api/session). Drawing each of them afresh for
// every visit capped the shop at about 8 pages a second (load test, December 2026).
// Pages that DO read the visitor's cookies, session or filters say so themselves with
// `export const dynamic = "force-dynamic"`: a page cached on its first visit may not read them.
// A new page under app/[lang] that needs the visitor must carry that line too.

export async function generateMetadata({
  params,
}: LayoutProps<"/[lang]">): Promise<Metadata> {
  const lang = asLang((await params).lang);
  const t = dict(lang).meta;
  return {
    title: { default: t.title, template: "%s · Deed Technologies" },
    description: t.description,
    // Pages that don't call pageMeta still get the full link preview (Next.js replaces openGraph whole, never merges it).
    openGraph: { type: "website", siteName: "Deed Technologies", locale: lang === "sw" ? "sw_KE" : "en_KE", images: [DEFAULT_SHARE_IMAGE] },
    // Kiswahili pages are indexed only once translated (each translated page says so); see lib/i18n pageMeta.
    ...(lang === "sw" ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Store pages in English or Kiswahili (Phase 4): the header, footer and page text follow the language. */
export default async function LangLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  // The phone, WhatsApp, email and social links set in the ERP (E-commerce → Settings), before anything shows them.
  await loadStoreProfile();
  // The live site refuses a placeholder phone number or a localhost address (lib/site.ts).
  assertLaunchSettings();
  const raw = (await params).lang;
  // Only /en and /sw exist; anything else is a 404.
  if (!(LANGS as readonly string[]).includes(raw)) notFound();
  const lang = asLang(raw);
  setRequestLang(lang);
  // The shops' opening hours for "Collect today / tomorrow / Monday" on product pages and cards (components/CollectWhen.tsx).
  const shops = (await getLocations().catch(() => [])).filter((l) => l.kind === "shop").map((l) => ({ id: l.id, hours: l.hours }));
  return (
    <LangProvider lang={lang}>
    <CollectionHoursProvider value={{ shops, holidays: storeHolidays(), cutoffMins: collectCutoff() }}>
      <div lang={lang === "sw" ? "sw-KE" : "en-KE"} className="lang-root">
        <a href="#main" className="skip-link">
          {dict(lang).chrome.skip}
        </a>
        {/* Reads the address's query, so it sits in its own boundary and the page around it still renders on the server. */}
        <Suspense fallback={null}>
          <NavProgress label={dict(lang).chrome.loadingPage} />
        </Suspense>
        <SiteHeader lang={lang} />
        <main id="main">{children}</main>
        <CompareBar />
        <SiteFooter lang={lang} />
        <ChromeMotion />
        {lang === "sw" ? <RememberLang /> : null}
        <JsonLd data={[organizationLd(), websiteLd()]} />
      </div>
    </CollectionHoursProvider>
    </LangProvider>
  );
}
