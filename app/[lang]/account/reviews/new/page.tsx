import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { accountScope } from "@/lib/account";
import { reviewableItems } from "@/lib/reviews";

export const metadata: Metadata = { title: "Write a review", robots: { index: false } };

export default async function NewReviewPage({ searchParams }: PageProps<"/[lang]/account/reviews/new">) {
  const { session, orderWhere } = await accountScope("/account/reviews");
  const itemId = (await searchParams).item;
  const item = typeof itemId === "string" ? (await reviewableItems(orderWhere)).find((i) => i.id === itemId) : undefined;
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/reviews" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        {item ? (
          <>
            <p className="eyebrow">Verified buyer · order {item.order.number}</p>
            <h2 className="t-h2" style={{ margin: "6px 0 18px" }}>
              {item.name}
            </h2>
            <ReviewForm itemId={item.id} icons={{ star: <Icon name="star" />, empty: <Icon name="star-empty" /> }} />
          </>
        ) : (
          <p className="t-body2">
            This item can&apos;t be reviewed: it isn&apos;t on your account, hasn&apos;t reached you yet, or you&apos;ve already reviewed it. See <Link href="/account/reviews">your reviews</Link>.
          </p>
        )}
      </div>
    </div>
  );
}
