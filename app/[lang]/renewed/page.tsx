import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Listing } from "@/components/Listing";
import { availability, oneCardPerModel } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { DEPARTMENT_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export const revalidate = 3600;

const T = texts({
  en: {
    title: "Renewed laptops, tested by Deed",
    crumb: "Renewed laptops",
    description: "Every renewed laptop Deed has in stock, each with its own bench record: grade, battery health and every check it passed.",
    subtitle: (n: number) => `${n} ${n === 1 ? "model" : "models"} in stock, each unit with its own bench record: grade, battery health and every check.`,
  },
  sw: {
    title: "Laptop zilizofanywa upya, zilizopimwa na Deed",
    crumb: "Laptop zilizofanywa upya",
    description: "Kila laptop iliyofanywa upya ambayo Deed inayo, kila moja na rekodi yake ya kupimwa: daraja, afya ya betri na kila kipimo ilichopita.",
    subtitle: (n: number) => `Modeli ${n} zipo, kila kifaa na rekodi yake ya kupimwa: daraja, afya ya betri na kila kipimo.`,
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/renewed">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/renewed") };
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
    </>
  );
}
