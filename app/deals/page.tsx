import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Countdown } from "@/components/Countdown";
import { Icon } from "@/components/Icon";
import { ProductGrid } from "@/components/ProductCard";
import { activeCampaign, liveCampaign, sortProducts } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { itemListLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/JsonLd";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Deals",
  description: "Live deals on tested renewed laptops and office IT, with honest reference prices and end dates.",
  alternates: { canonical: "/deals" },
};

function endDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Africa/Nairobi" });
}

/**
 * Deals (A1.12): every product in the live campaign with its end date and
 * countdown. Reference prices are the price charged for at least 28 days
 * before the deal; the ERP sets both and checks the deal again at payment.
 */
export default async function DealsPage() {
  const now = Date.now();
  const products = await getProducts();
  const campaign = liveCampaign(products, now);
  const deals = sortProducts(
    products.filter((p) => activeCampaign(p, now)),
    "best",
    now,
  );

  if (!campaign || !deals.length) {
    return (
      <div className="container">
        <Breadcrumbs items={[{ name: "Deals", href: "/deals" }]} />
        <div className="state">
          <div className="state-mark">
            <Icon name="tag" />
          </div>
          <h1 className="t-h2">No deals running right now</h1>
          <p>Our prices are set fairly every day. The next sale will show up here first.</p>
          <Link href="/c/laptops" className="btn btn-secondary">
            Browse laptops
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Deals", href: "/deals" }]} />
      <header className="page-head">
        <div>
          <p className="eyebrow">Deals</p>
          <h1 className="t-h1 page-head-title">
            {campaign.name} · ends {endDate(campaign.endsAt)}
          </h1>
          <p className="t-body2">Reference prices are what we charged for at least 28 days before the deal.</p>
        </div>
        <Countdown endsAt={campaign.endsAt} initialNow={now} />
      </header>
      <ProductGrid products={deals} now={now} />
      <JsonLd data={itemListLd(deals)} />
    </div>
  );
}
