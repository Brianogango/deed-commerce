import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { StatusChip } from "@/components/StatusChip";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { erpContactFor, shopPurchases, type ShopPurchase } from "@/lib/erp/customers";
import { formatShortDate, KES_NUMBER } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { CANCELLED, DONE, IN_PROGRESS } from "@/lib/order-view";

const T = texts({
  en: {
    title: "Orders",
    filters: { all: "All", progress: "In progress", done: "Completed", cancelled: "Cancelled" },
    show: "Show",
    cols: { order: "Order", date: "Date", items: "Items", channel: "Channel", total: "Total (KES)", status: "Status" },
    online: "Online",
    inShop: "In shop",
    paid: "Paid",
    balance: (kes: string) => `KES ${kes} to pay`,
    verify: "To see what you bought in our shops too, confirm it's you.",
    verifyLink: "Confirm it's you",
    shopUnavailable: "Purchases from our shops can't be shown right now. Online orders are all here.",
    empty: "No orders here yet.",
    shop: "Shop laptops",
  },
  sw: {
    title: "Oda",
    filters: { all: "Zote", progress: "Zinaendelea", done: "Zimekamilika", cancelled: "Zimesitishwa" },
    show: "Onyesha",
    cols: { order: "Oda", date: "Tarehe", items: "Bidhaa", channel: "Njia", total: "Jumla (KES)", status: "Hali" },
    online: "Mtandaoni",
    inShop: "Dukani",
    paid: "Imelipwa",
    balance: (kes: string) => `KES ${kes} za kulipa`,
    verify: "Ili kuona pia ulichonunua madukani mwetu, thibitisha ni wewe.",
    verifyLink: "Thibitisha ni wewe",
    shopUnavailable: "Ununuzi wa madukani hauwezi kuonyeshwa sasa hivi. Oda zote za mtandaoni ziko hapa.",
    empty: "Bado hakuna oda hapa.",
    shop: "Nunua laptop",
  },
});
type Filter = keyof typeof T.en.filters;

export async function generateMetadata({ params }: PageProps<"/[lang]/account/orders">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Orders (A3.2): online orders, and once the account has proven the number is
 * theirs, what they bought in Deed's shops (from the ERP, by contact id).
 * Shop purchases show under All and Completed.
 */
export default async function OrdersPage({ params, searchParams }: PageProps<"/[lang]/account/orders">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const FILTERS = t.filters;
  const { session, orderWhere } = await accountScope("/account/orders");
  const raw = (await searchParams).show;
  const filter: Filter = typeof raw === "string" && raw in FILTERS ? (raw as Filter) : "all";
  const states = filter === "progress" ? IN_PROGRESS : filter === "done" ? DONE : filter === "cancelled" ? CANCELLED : undefined;
  const orders = await db.order.findMany({ where: { ...orderWhere, ...(states ? { state: { in: states } } : {}) }, orderBy: { createdAt: "desc" }, include: { items: true }, take: 100 });
  let shop: ShopPurchase[] = [];
  let shopFailed = false;
  if (filter === "all" || filter === "done") {
    try {
      const contactId = await erpContactFor(session.customer, session.fullAccess);
      shop = contactId ? (await shopPurchases(contactId)).filter((p) => filter === "all" || p.status === "paid") : [];
    } catch {
      shopFailed = true;
    }
  }
  type Row = { kind: "online"; at: Date; o: (typeof orders)[number] } | { kind: "shop"; at: Date; p: ShopPurchase };
  const rows: Row[] = [
    ...orders.map((o) => ({ kind: "online" as const, at: o.createdAt, o })),
    ...shop.map((p) => ({ kind: "shop" as const, at: new Date(`${p.date}T12:00:00+03:00`), p })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/orders" />
      <h2 className="t-h2" style={{ marginBottom: 12 }}>
        {t.title}
      </h2>
      <nav className="chips" aria-label={t.show} style={{ marginBottom: 16 }}>
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Link key={f} href={f === "all" ? "/account/orders" : `/account/orders?show=${f}`} className={`chip chip-sm${filter === f ? " is-selected" : ""}`} aria-current={filter === f ? "page" : undefined}>
            {FILTERS[f]}
          </Link>
        ))}
      </nav>
      {!session.fullAccess ? (
        <p className="t-small t-muted" style={{ marginBottom: 12 }}>
          {t.verify} <Link href="/account/verify?next=/account/orders" className="text-link">{t.verifyLink}</Link>
        </p>
      ) : shopFailed ? (
        <p className="t-small t-muted" style={{ marginBottom: 12 }}>{t.shopUnavailable}</p>
      ) : null}
      {rows.length ? (
        <div className="table-wrap">
          <table className="table orders-table">
            <thead>
              <tr>
                <th scope="col">{t.cols.order}</th>
                <th scope="col">{t.cols.date}</th>
                <th scope="col">{t.cols.items}</th>
                <th scope="col">{t.cols.channel}</th>
                <th scope="col">{t.cols.total}</th>
                <th scope="col">{t.cols.status}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) =>
                r.kind === "online" ? (
                  <tr key={r.o.id}>
                    <td>
                      <Link href={r.o.state === "AWAITING_PAYMENT" ? `/checkout/status/${r.o.number}` : `/orders/${r.o.number}`}>
                        <strong>{r.o.number}</strong>
                      </Link>
                    </td>
                    <td>{formatShortDate(r.o.createdAt, lang)}</td>
                    <td>
                      {r.o.items[0]?.name.split(" · ")[0]}
                      {r.o.items.length > 1 ? ` +${r.o.items.length - 1}` : ""}
                    </td>
                    <td>{t.online}</td>
                    <td>
                      <strong>{KES_NUMBER.format(r.o.total)}</strong>
                    </td>
                    <td>
                      <StatusChip state={r.o.state} />
                    </td>
                  </tr>
                ) : (
                  <tr key={`shop-${r.p.number}`}>
                    <td>
                      <strong>{r.p.number}</strong>
                    </td>
                    <td>{formatShortDate(r.at, lang)}</td>
                    <td>
                      {r.p.items[0]?.description.split(" · ")[0]}
                      {r.p.items.length > 1 ? ` +${r.p.items.length - 1}` : ""}
                    </td>
                    <td>{t.inShop}</td>
                    <td>
                      <strong>{KES_NUMBER.format(r.p.total)}</strong>
                    </td>
                    <td>
                      <span className={`status-chip tone-${r.p.status === "paid" ? "success" : "warning"}`}>{r.p.status === "paid" ? t.paid : t.balance(KES_NUMBER.format(r.p.balance))}</span>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="state">
          <p>{t.empty}</p>
          <Link href="/c/laptops" className="btn btn-secondary">
            {t.shop}
          </Link>
        </div>
      )}
    </div>
  );
}
