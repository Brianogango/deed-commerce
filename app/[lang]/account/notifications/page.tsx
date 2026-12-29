import type { Metadata } from "next";

import { UpdatesList } from "@/components/account/UpdatesList";
import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { accountScope } from "@/lib/account";
import { customerUpdates } from "@/lib/customer-updates";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Notifications",
    note: "What has happened to your orders and returns in the last 30 days. We also send these by SMS or email, as you chose in your message preferences.",
    empty: "Nothing yet. When an order is paid, ready or on its way, you'll see it here.",
    shop: "Shop the store",
    isNew: "New",
    view: "View",
  },
  sw: {
    title: "Taarifa",
    note: "Kilichotokea kwenye oda na marejesho yako katika siku 30 zilizopita. Pia tunazituma kwa SMS au barua pepe, kama ulivyochagua kwenye mapendeleo ya ujumbe.",
    empty: "Hakuna bado. Oda ikilipwa, ikiwa tayari au ikiwa njiani, utaiona hapa.",
    shop: "Tembelea duka",
    isNew: "Mpya",
    view: "Angalia",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/notifications">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Notifications: every update on the customer's orders and returns, on the site itself (lib/order-updates.ts). */
export default async function NotificationsPage({ params }: PageProps<"/[lang]/account/notifications">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { session, orderWhere } = await accountScope("/account/notifications");
  const items = await customerUpdates(orderWhere, lang, 40);
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/notifications" />
      <h2 className="t-h2" style={{ marginBottom: 8 }}>
        {t.title}
      </h2>
      <p className="t-small t-muted" style={{ marginBottom: 16, maxWidth: 640 }}>
        {t.note}
      </p>
      {items.length ? (
        <div className="card" style={{ maxWidth: 760, padding: "4px 20px" }}>
          <UpdatesList items={items} t={{ isNew: t.isNew, view: t.view }} locale={lang === "sw" ? "sw-KE" : "en-GB"} />
        </div>
      ) : (
        <EmptyState icon="bell" action={{ href: "/", label: t.shop }}>
          {t.empty}
        </EmptyState>
      )}
    </div>
  );
}
