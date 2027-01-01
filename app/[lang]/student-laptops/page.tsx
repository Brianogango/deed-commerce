import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { LandingFaqs, LandingHero, LandingMore, ModelTable, RENEWED_PROOF } from "@/components/Landing";
import { ProductGrid } from "@/components/ProductCard";
import { currentPrice, oneCardPerModel, studentLaptopsHref } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { NEED_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { landingInSearch, modelRows, studentLaptops } from "@/lib/landing";
import { storeFaqs } from "@/lib/landing-faqs";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/student-laptops">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return {
    title: "Student laptops in Kenya under KES 30,000",
    description: "Laptops for university and college students: under KES 30,000, battery health of 80% or more, tested at our Nairobi shop with a 6-month warranty. Save up by M-Pesa with Lipa Pole Pole.",
    ...pageMeta(lang, "/student-laptops"),
    ...(landingInSearch("/student-laptops", await getProducts()) ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function StudentLaptopsPage() {
  const [products, faq] = await Promise.all([getProducts(), storeFaqs()]);
  const now = Date.now();
  const list = studentLaptops(products, now);
  return (
    <div className="container">
      <LandingHero
        crumb="Student laptops"
        path="/student-laptops"
        eyebrow="For university and college"
        title="Student laptops under KES 30,000"
        sub={list[0] ? `${list.length} in stock today from ${formatKes(currentPrice(list[0], now))}, every one with a battery we measured at 80% health or better.` : "None in stock at this moment. Message us and we'll tell you when one is ready."}
        photo={NEED_PHOTOS.students}
        proof={RENEWED_PROOF}
        cta={{ href: list.length ? "#laptops" : "/renewed", label: list.length ? "See the laptops" : "See all refurbished laptops" }}
        second={{ href: "/lipa-pole-pole", label: "Save up with Lipa Pole Pole" }}
      />
      {list.length ? (
        <section className="section" id="laptops" aria-labelledby="list-title">
          <h2 className="t-h2" id="list-title" style={{ marginBottom: 16 }}>
            Ready for class
          </h2>
          <ProductGrid products={oneCardPerModel(list, now)} now={now} />
          <p style={{ marginTop: 16 }}>
            <Link href={studentLaptopsHref} className="text-link">
              Filter these by brand, memory or screen size
            </Link>
          </p>
        </section>
      ) : null}
      <ModelTable rows={modelRows(list, now)} title="Compare them side by side" />
      <section className="section guide prose" aria-labelledby="advice">
        <h2 id="advice">Choosing one for your course</h2>
        <ul>
          <li>
            <strong>Business, law, education, arts:</strong> any laptop on this page with 8 GB of memory or more. Your work is documents, research and video classes.
          </li>
          <li>
            <strong>Computer science and IT:</strong> go for 16 GB of memory if you can, or a laptop whose memory can be upgraded later. Ask us which ones can.
          </li>
          <li>
            <strong>Engineering, architecture, design:</strong> programs such as AutoCAD need a separate graphics chip, which usually costs more than KES 30,000. Look at our <Link href="/search?q=zbook">workstation laptops</Link>.
          </li>
        </ul>
        <h2>If you can&apos;t pay all at once</h2>
        <p>
          With <Link href="/lipa-pole-pole">Lipa Pole Pole</Link> you put money aside by M-Pesa and collect the laptop once it&apos;s fully paid. There&apos;s no interest and no credit check. An old laptop can also <Link href="/trade-in">bring the price down</Link>.
        </p>
        <p>
          Want more detail? Read <Link href="/guides/best-laptop-for-students-kenya">what&apos;s the best laptop for a student in Kenya</Link>.
        </p>
      </section>
      <LandingFaqs
        faqs={[
          { q: "Is a refurbished laptop good enough for four years of university?", a: "For documents, research and video classes, a tested business laptop with 8 GB of memory and an SSD is enough today. Expect to replace the battery at some point: every laptop battery weakens with use, whatever you pay for it. The 6-month warranty covers faults in the laptop." },
          faq.pay,
          faq.delivery,
          faq.returns,
        ]}
      />
      <LandingMore current="/student-laptops" />
    </div>
  );
}
