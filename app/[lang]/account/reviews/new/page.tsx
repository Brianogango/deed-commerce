import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { accountScope } from "@/lib/account";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { reviewableItems } from "@/lib/reviews";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Write a review",
    verified: (n: string) => `Verified buyer · order ${n}`,
    cant: "This item can't be reviewed: it isn't on your account, hasn't reached you yet, or you've already reviewed it. See",
    yours: "your reviews",
  },
  sw: {
    title: "Andika maoni",
    verified: (n: string) => `Mnunuzi aliyethibitishwa · oda ${n}`,
    cant: "Bidhaa hii haiwezi kupewa maoni: haipo kwenye akaunti yako, bado haijakufikia, au tayari umeitolea maoni. Angalia",
    yours: "maoni yako",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/reviews/new">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function NewReviewPage({ params, searchParams }: PageProps<"/[lang]/account/reviews/new">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { session, orderWhere } = await accountScope("/account/reviews");
  const itemId = (await searchParams).item;
  const item = typeof itemId === "string" ? (await reviewableItems(orderWhere)).find((i) => i.id === itemId) : undefined;
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/reviews" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        {item ? (
          <>
            <p className="eyebrow">{t.verified(item.order.number)}</p>
            <h2 className="t-h2" style={{ margin: "6px 0 18px" }}>
              {item.name}
            </h2>
            <ReviewForm itemId={item.id} icons={{ star: <Icon name="star" />, empty: <Icon name="star-empty" /> }} />
          </>
        ) : (
          <p className="t-body2">
            {t.cant} <Link href="/account/reviews">{t.yours}</Link>.
          </p>
        )}
      </div>
    </div>
  );
}
