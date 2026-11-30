import Link from "next/link";

import { RecentlyViewed } from "@/components/compare/RecentlyViewed";

import { Icon } from "@/components/Icon";
import { ProductCard } from "@/components/ProductCard";
import { ProductImage } from "@/components/ProductImage";
import { departmentHref } from "@/components/SiteChrome";
import { ShelfArrows } from "@/components/ShelfArrows";
import { Slideshow } from "@/components/Slideshow";
import { activeCampaign, availability, discountPct, liveCampaign, productHref, sortProducts } from "@/lib/catalog";
import { getMenu, getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { formatDate, formatKes, formatTimeLeft } from "@/lib/format";

// Pre-built on the CDN; ERP webhooks refresh it within seconds of a change.
export const revalidate = 3600;

const QUICK_PICKS = [
  { label: "For students", icon: "laptop", href: "/search?q=laptop+under+35k" },
  { label: "For work", icon: "building", href: "/c/laptops?sort=best&condition=Renewed+%C2%B7+Grade+A" },
  { label: "Under 30k", icon: "tag", href: "/c/laptops?max=30000" },
  { label: "Core i7", icon: "memory", href: "/search?q=core+i7" },
  { label: "16 GB memory", icon: "memory", href: "/c/laptops?memory=16+GB" },
  { label: "Collect today", icon: "store", href: "/c/laptops?today=1" },
];

function Shelf({ eyebrow, title, href, linkLabel, products, now }: { eyebrow: string; title: string; href: string; linkLabel: string; products: Product[]; now: number }) {
  if (!products.length) return null;
  const id = href.replace(/[^a-z0-9]+/gi, "-");
  return (
    <section className="section container" aria-labelledby={`shelf-${id}`}>
      <div className="section-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="t-h2" id={`shelf-${id}`}>
            {title}
          </h2>
        </div>
        <span className="section-actions">
          <Link href={href} className="text-link">
            {linkLabel} <Icon name="arrow-right" />
          </Link>
          <ShelfArrows target={`shelf-list-${id}`} prevIcon={<Icon name="chevron-left" />} nextIcon={<Icon name="chevron-right" />} />
        </span>
      </div>
      <div className="shelf" id={`shelf-list-${id}`}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} now={now} />
        ))}
      </div>
    </section>
  );
}

export default async function HomePage() {
  const [products, menu] = await Promise.all([getProducts(), getMenu()]);
  const now = Date.now();
  const campaign = liveCampaign(products, now);
  const sellable = products.filter((p) => availability(p).orderable);

  const deals = sortProducts(sellable.filter((p) => activeCampaign(p, now)), "best", now).slice(0, 8);
  const renewed = sellable
    .filter((p) => p.mode === "deed_renewed")
    .sort((a, b) => (b.unit?.passport.testedAt ?? "").localeCompare(a.unit?.passport.testedAt ?? ""));
  const newInStock = sortProducts(sellable.filter((p) => p.mode === "new_stocked"), "best", now).slice(0, 8);
  const heroDeal = deals[0];
  const renewedDealBrands = [...new Set(deals.filter((p) => p.mode === "deed_renewed").map((p) => p.brand))];
  const freshUnit = renewed[0];

  const slides: { label: string; node: React.ReactNode }[] = [];

  if (campaign && heroDeal) {
    const c = activeCampaign(heroDeal, now)!;
    slides.push({
      label: campaign.name,
      node: (
        <div className="hero hero-campaign">
          <div className="hero-copy">
            <p className="eyebrow">
              Deed · {campaign.name} · ends in {formatTimeLeft(campaign.endsAt, now)}
            </p>
            <h1 className="t-display">
              {campaign.name.split(" ")[0]} <span className="outline">{campaign.name.split(" ").slice(1).join(" ")}</span>
            </h1>
            <p className="hero-sub">
              {renewedDealBrands.length
                ? `Up to ${campaign.maxPct}% off tested ${renewedDealBrands.join(" and ")} laptops. Same bench test, same 6-month warranty.`
                : `Up to ${campaign.maxPct}% off ${campaign.count} products, while the sale lasts.`}
            </p>
            <div className="action-row">
              <Link href="/deals" className="btn btn-primary btn-lg">
                Shop the sale
              </Link>
              <Link href="/deals" className="text-link on-dark">
                See all {campaign.count} deals <Icon name="arrow-right" />
              </Link>
            </div>
          </div>
          <Link href={productHref(heroDeal)} className="hero-visual" aria-label={`${heroDeal.name}, ${formatKes(c.dealPrice)}`}>
            <div className="hero-well">
              <ProductImage product={heroDeal} sizes="(max-width: 900px) 80vw, 480px" priority />
            </div>
            <div className="hero-price-card">
              <span className="t-small t-muted">{heroDeal.brand} {heroDeal.name.split(" — ")[0]?.replace(heroDeal.brand, "").trim()}</span>
              <span className="price" style={{ fontSize: 24 }}>
                {formatKes(c.dealPrice)}
              </span>
              <span className="t-small">
                <span className="price-was">{formatKes(c.referencePrice)}</span>{" "}
                <span className="badge badge-grade-a" style={{ height: 20 }}>
                  −{discountPct(c)}%
                </span>
              </span>
            </div>
          </Link>
        </div>
      ),
    });
  }

  if (freshUnit?.unit) {
    const pp = freshUnit.unit.passport;
    const passed = pp.checks.filter((c) => c.passed).length;
    slides.push({
      label: "Tested this week",
      node: (
        <div className="hero hero-light">
          <div className="hero-copy">
            <p className="eyebrow">Tested {formatDate(pp.testedAt)} · serial {pp.serialMasked}</p>
            <h2 className="t-display">Buy tested.</h2>
            <p className="hero-sub">
              Every renewed laptop is checked on our bench, and you see what we found: battery, storage, every port, every key.
            </p>
            <div className="action-row">
              <Link href={productHref(freshUnit)} className="btn btn-primary btn-lg">
                See this laptop
              </Link>
              <Link href="/help/grades" className="text-link">
                How we grade <Icon name="arrow-right" />
              </Link>
            </div>
          </div>
          <div className="hero-passport card">
            <p className="eyebrow">Unit passport</p>
            <p className="t-h3">{freshUnit.name.split(" — ")[0]}</p>
            <dl>
              <div>
                <dt>Grade</dt>
                <dd>{pp.grade}</dd>
              </div>
              <div>
                <dt>Battery</dt>
                <dd>{pp.batteryHealthPct}% health</dd>
              </div>
              <div>
                <dt>SSD</dt>
                <dd>{pp.storageHealthPct}% health</dd>
              </div>
              <div>
                <dt>Checks</dt>
                <dd>
                  {passed} of {pp.checks.length} passed
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ),
    });
  }

  slides.push({
    label: "IT services",
    node: (
      <div className="hero hero-navy">
        <div className="hero-copy">
          <p className="eyebrow">IT services for offices</p>
          <h2 className="t-display">Your IT, looked after.</h2>
          <p className="hero-sub">Support contracts, CCTV and network installation, and device setup across Nairobi. Tell us what you need and we&apos;ll quote.</p>
          <div className="action-row">
            <Link href="/services#quote" className="btn btn-primary btn-lg">
              Ask for a quote
            </Link>
            <Link href="/services" className="text-link on-dark">
              What we do <Icon name="arrow-right" />
            </Link>
          </div>
        </div>
        <div className="hero-icons" aria-hidden="true">
          <Icon name="headset" />
          <Icon name="video" />
          <Icon name="network-wired" />
          <Icon name="screwdriver-wrench" />
        </div>
      </div>
    ),
  });

  slides.push({
    label: "For business",
    node: (
      <div className="hero hero-light">
        <div className="hero-copy">
          <p className="eyebrow">Deed for business</p>
          <h2 className="t-display">Equip the whole team.</h2>
          <p className="hero-sub">Matched batches of tested laptops, tax invoices through eTIMS, and one place for warranty and repairs.</p>
          <div className="action-row">
            <Link href="/business" className="btn btn-primary btn-lg">
              Get a business quote
            </Link>
          </div>
        </div>
        <div className="hero-icons light" aria-hidden="true">
          <Icon name="building" />
          <Icon name="laptop" />
          <Icon name="print" />
          <Icon name="shield-halved" />
        </div>
      </div>
    ),
  });

  return (
    <>
      <div className="container">
        <Slideshow
          slides={slides.map((s) => s.node)}
          labels={slides.map((s) => s.label)}
          prevIcon={<Icon name="chevron-left" />}
          nextIcon={<Icon name="chevron-right" />}
        />

        <div className="chips chips-scroll quick-picks" aria-label="Popular">
          <span className="t-small t-muted" style={{ alignSelf: "center", marginRight: 4 }}>
            Popular:
          </span>
          {QUICK_PICKS.map((q) => (
            <Link key={q.label} href={q.href} className="chip">
              <Icon name={q.icon} />
              {q.label}
            </Link>
          ))}
        </div>
      </div>

      <section className="section container" aria-labelledby="departments">
        <p className="eyebrow">Shop by department</p>
        <h2 className="t-h2" id="departments" style={{ marginTop: 8 }}>
          Everything for home and office IT.
        </h2>
        <ul className="dept-grid">
          {menu.departments.map((d) => (
            <li key={d.slug}>
              <Link href={departmentHref(d.slug, d.kind)} className="dept-tile">
                <span className="dept-circle">
                  <Icon name={d.icon} />
                </span>
                <strong>{d.name}</strong>
                <span className="t-small t-muted">{d.kind === "services" ? "Request a quote" : `${d.count} in stock`}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {campaign ? (
        <Shelf
          eyebrow={`${campaign.name} · ends in ${formatTimeLeft(campaign.endsAt, now)}`}
          title="Today's best deals"
          href="/deals"
          linkLabel={`All ${campaign.count} deals`}
          products={deals}
          now={now}
        />
      ) : null}

      <Shelf eyebrow="Deed-tested renewed" title="Fresh off the bench" href="/c/laptops?category=renewed-laptops" linkLabel="All renewed laptops" products={renewed.slice(0, 8)} now={now} />

      <div className="container">
        <RecentlyViewed title="Pick up where you left off" limit={4} />
      </div>

      <section className="section container">
        <div className="banner">
          <div>
            <p className="eyebrow">Unit passport</p>
            <h2 className="t-h2">See the test results before you buy.</h2>
            <p className="t-body2" style={{ marginTop: 10, maxWidth: 520 }}>
              Each renewed laptop shows its own bench record: battery health, storage health, every check passed and any marks on the case. The photos are of that exact machine.
            </p>
          </div>
          <Link href="/help/grades" className="btn btn-secondary">
            Read the grade guide
          </Link>
        </div>
      </section>

      <Shelf eyebrow="New, sealed" title="In stock at Deed" href="/search?q=new" linkLabel="Search new items" products={newInStock} now={now} />

      <section className="section container" aria-label="Why buy from Deed">
        <ul className="trust-row">
          <li>
            <Icon name="screwdriver-wrench" />
            <span>
              <strong>Bench-tested</strong> Every renewed laptop, every check shown
            </span>
          </li>
          <li>
            <Icon name="shield-halved" />
            <span>
              <strong>6-month warranty</strong> On renewed laptops, repaired by Deed
            </span>
          </li>
          <li>
            <Icon name="store" />
            <span>
              <strong>Collect today</strong> At our Nairobi shop, or get delivery
            </span>
          </li>
          <li>
            <Icon name="rotate-left" />
            <span>
              <strong>7-day returns</strong> On renewed laptops, for any reason
            </span>
          </li>
        </ul>
      </section>
    </>
  );
}
