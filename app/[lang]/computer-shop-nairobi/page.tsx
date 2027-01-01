import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { LandingFaqs, LandingHero, LandingMore } from "@/components/Landing";
import { ProductGrid } from "@/components/ProductCard";
import { availability, oneCardPerModel } from "@/lib/catalog";
import { getLocations, getMenu, getProducts } from "@/lib/erp/client";
import { DEPARTMENT_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { renewedLaptops } from "@/lib/landing";
import { storeFaqs } from "@/lib/landing-faqs";
import { site, whatsappLink } from "@/lib/site";
import { storesLd } from "@/lib/structured-data";

export const revalidate = 60;

/** The shop people can walk into: the first point with a real address and map pin (E-commerce → Settings in the ERP). */
const shopOf = (list: Awaited<ReturnType<typeof getLocations>>) => list.find((l) => storesLd([l]).length);

export async function generateMetadata({ params }: PageProps<"/[lang]/computer-shop-nairobi">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  const shop = shopOf(await getLocations().catch(() => []));
  return {
    title: "Computer shop in Nairobi CBD",
    description: `Visit Deed Technologies${shop ? ` at ${shop.address}, ${shop.town}` : " in Nairobi"}: tested refurbished laptops, new computers, printers, networking and repairs. Opening hours, map and what's in stock.`,
    ...pageMeta(lang, "/computer-shop-nairobi"),
  };
}

export default async function NairobiShopPage() {
  const [products, menu, locations, faq] = await Promise.all([getProducts(), getMenu(), getLocations().catch(() => []), storeFaqs()]);
  const now = Date.now();
  const shop = shopOf(locations);
  const map = shop ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}` : null;
  const hours = shop?.hours.map((h) => `${h.days}: ${h.hours}`).join("; ");
  const ready = products.filter((p) => availability(p).collectToday);
  return (
    <div className="container">
      <LandingHero
        crumb="Nairobi shop"
        path="/computer-shop-nairobi"
        eyebrow="Visit us"
        title="Our computer shop in Nairobi CBD"
        sub={shop ? `${shop.address}, ${shop.town}. Try a laptop before you pay, collect an order or bring one in for repair.` : "Try a laptop before you pay, collect an order or bring one in for repair."}
        photo={DEPARTMENT_PHOTOS.laptops!}
        proof={[["laptop", "See it before you buy"], ["clock", "Free collection"], ["screwdriver-wrench", "Repairs in our workshop"], ["wallet", "M-Pesa accepted"]]}
        cta={{ href: "#visit", label: "Hours and directions" }}
        second={{ href: "/c/laptops", label: "See what's in stock" }}
      />
      <section className="section landing-visit" id="visit" aria-label="Visit the shop">
        <div className="card">
          <h2 className="t-h3">Where we are</h2>
          {shop ? (
            <address>
              {shop.address}
              <br />
              {shop.town}, Kenya
            </address>
          ) : (
            <p>Nairobi, Kenya</p>
          )}
          {map ? (
            <a href={map} className="btn btn-primary" rel="noopener">
              Get directions <Icon name="arrow-right" />
            </a>
          ) : null}
        </div>
        <div className="card">
          <h2 className="t-h3">When we&apos;re open</h2>
          {shop?.hours.length ? (
            <dl>
              {shop.hours.map((h) => (
                <div key={h.days}>
                  <dt>{h.days}</dt>
                  <dd>{h.hours}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <p className="t-small t-muted">Hours can change on public holidays. Call before you travel far.</p>
        </div>
        <div className="card">
          <h2 className="t-h3">Ask before you come</h2>
          <p>We can check that what you want is at the shop.</p>
          <p>
            <a href={`tel:+${site.phoneCall}`} className="text-link">
              {site.phoneDisplay}
            </a>
            <br />
            <a href={whatsappLink("Hello Deed, I'd like to visit your shop.")} className="text-link">
              WhatsApp us
            </a>
            <br />
            <a href={`mailto:${site.email}`} className="text-link">
              {site.email}
            </a>
          </p>
        </div>
      </section>
      <section className="section guide prose" aria-labelledby="do-title">
        <h2 id="do-title">What you can do here</h2>
        <ul>
          <li>
            <strong>Look at a laptop properly.</strong> Open it, type on it and compare it with the test results on its page.
          </li>
          <li>
            <strong>Collect an order.</strong> Order online, and we&apos;ll tell you when it&apos;s ready. Collection is free.
          </li>
          <li>
            <strong>Get something fixed.</strong> We repair laptops in our workshop, whether or not you bought them here. <Link href="/repairs">Book a repair</Link>
          </li>
          <li>
            <strong>Trade in an old laptop.</strong> Get an estimate online, then we inspect it at the shop. <Link href="/trade-in">Get an estimate</Link>
          </li>
        </ul>
        <h2>What we sell</h2>
        <ul>
          {menu.departments
            .filter((d) => d.kind === "products")
            .map((d) => {
              const n = ready.filter((p) => p.departmentSlug === d.slug).length;
              return (
                <li key={d.slug}>
                  <Link href={`/c/${d.slug}`}>{d.name}</Link>
                  {n ? `: ${n} in stock now` : ": ordered in for you"}
                </li>
              );
            })}
        </ul>
      </section>
      <section className="section" aria-labelledby="try-title">
        <h2 className="t-h2" id="try-title" style={{ marginBottom: 16 }}>
          Refurbished laptops to try
        </h2>
        <ProductGrid products={oneCardPerModel(renewedLaptops(products, now), now).slice(0, 8)} now={now} />
      </section>
      <LandingFaqs
        faqs={[
          ...(shop ? [{ q: "Where is the Deed shop?", a: `${shop.address}, ${shop.town}.` }] : []),
          ...(hours ? [{ q: "What time do you open?", a: `${hours}.` }] : []),
          faq.pay,
          faq.delivery,
          faq.tradeIn,
        ]}
      />
      {shop ? <JsonLd data={storesLd([shop])} /> : null}
      <LandingMore current="/computer-shop-nairobi" />
    </div>
  );
}
