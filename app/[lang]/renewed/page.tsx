import { loadStoreProfile } from "@/lib/store-profile";
import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { LandingFaqs, LandingMore, ModelTable } from "@/components/Landing";
import { Listing } from "@/components/Listing";
import { availability, oneCardPerModel } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { DEPARTMENT_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { modelRows, renewedLaptops } from "@/lib/landing";
import { storeFaqs } from "@/lib/landing-faqs";
import type { Product } from "@/lib/erp/types";
import Link from "@/components/StoreLink";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export const revalidate = 3600;

const T = texts({
  en: {
    title: "Refurbished laptops, tested by Deed",
    metaTitle: "Refurbished laptops in Kenya: tested, with a 6-month warranty",
    crumb: "Renewed laptops",
    description: "Refurbished laptops in stock in Nairobi, each with its own test record: grade, measured battery health and every check it passed. 6-month warranty, {renewedDays} days to return it, delivery across Kenya.",
    subtitle: (n: number) => `${n} ${n === 1 ? "model" : "models"} in stock, each unit with its own bench record: grade, battery health and every check.`,
  },
  sw: {
    title: "Laptop zilizofanywa upya, zilizopimwa na Deed",
    metaTitle: "Laptop zilizofanywa upya, zilizopimwa na Deed",
    crumb: "Laptop zilizofanywa upya",
    description: "Kila laptop iliyofanywa upya ambayo Deed inayo, kila moja na rekodi yake ya kupimwa: daraja, afya ya betri na kila kipimo ilichopita.",
    subtitle: (n: number) => `Modeli ${n} zipo, kila kifaa na rekodi yake ya kupimwa: daraja, afya ya betri na kila kipimo.`,
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/renewed">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  await loadStoreProfile();
  return { title: T[lang].metaTitle, description: T[lang].description, ...pageMeta(lang, "/renewed") };
}

/** Every Deed-tested renewed unit in stock, in any department (the home page's "All renewed laptops"). */
export default async function RenewedPage({ params, searchParams }: PageProps<"/[lang]/renewed">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const products = (await getProducts()).filter((p) => p.mode === "deed_renewed" && availability(p).orderable);
  const now = Date.now();
  return (
    <>
      <div className="container">
        <Breadcrumbs items={[{ name: t.crumb, href: "/renewed" }]} />
      </div>
      <Listing
        title={t.title}
        subtitle={t.subtitle(oneCardPerModel(products, now).length)}
        basePath="/renewed"
        products={products}
        params={await searchParams}
        noun="laptops"
        banner={DEPARTMENT_PHOTOS.laptops}
        now={now}
      />
      {/* The buying advice is in English only for now. */}
      {lang === "en" ? <RenewedAdvice products={products} now={now} /> : null}
    </>
  );
}

/** What people ask before buying refurbished, under the list itself. */
async function RenewedAdvice({ products, now }: { products: Product[]; now: number }) {
  const faq = await storeFaqs();
  return (
    <div className="container">
      <ModelTable rows={modelRows(renewedLaptops(products, now), now)} title="Every refurbished model in stock" />
      <section className="section guide prose" aria-labelledby="advice">
        <h2 id="advice">Renewed, refurbished, ex-UK: what&apos;s the difference?</h2>
        <p>
          &quot;Refurbished&quot; and &quot;ex-UK&quot; can mean anything from fully tested to simply wiped down. We call ours <strong>renewed</strong>, and it means one thing: this exact laptop went through our bench test, and the results are on its page for you to read before you pay.
        </p>
        <ul>
          <li>
            <strong>Battery health</strong> is measured and shown as a percentage.
          </li>
          <li>
            <strong>The grade</strong> says how it looks and how strong the battery is. <Link href="/help/grades">What the grades mean</Link>
          </li>
          <li>
            <strong>Every check</strong> is listed, including any it didn&apos;t pass.
          </li>
        </ul>
        <p>
          See <Link href="/guides/how-deed-tests-renewed-laptops">how we test them</Link>.
        </p>
      </section>
      <LandingFaqs faqs={[faq.reliable, faq.returns, faq.pay, faq.delivery, faq.tradeIn]} />
      <LandingMore current="/renewed" />
    </div>
  );
}
