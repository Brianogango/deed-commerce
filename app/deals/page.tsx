import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { Listing } from "@/components/Listing";
import { activeCampaign, liveCampaign } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { formatDate } from "@/lib/format";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Deals",
  description: "Live deals on tested renewed laptops and office IT, with honest reference prices and end dates.",
  alternates: { canonical: "/deals" },
};

/**
 * Deals (A1.12): every product in the live campaign with its end date.
 * Reference prices are the price charged for at least 28 days before the deal;
 * the ERP sets both and checks the deal again at payment.
 */
export default async function DealsPage({ searchParams }: PageProps<"/deals">) {
  const now = Date.now();
  const products = await getProducts();
  const campaign = liveCampaign(products, now);
  const deals = products.filter((p) => activeCampaign(p, now));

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
    <>
      <div className="container">
        <Breadcrumbs items={[{ name: "Deals", href: "/deals" }]} />
      </div>
      <Listing
        title={campaign.name}
        subtitle={`${deals.length} deals until ${formatDate(campaign.endsAt)}. The struck price is what we charged for at least 28 days before the sale.`}
        basePath="/deals"
        products={deals}
        params={await searchParams}
        now={now}
      />
    </>
  );
}
