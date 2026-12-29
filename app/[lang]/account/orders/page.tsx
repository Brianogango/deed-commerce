import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { StatusChip } from "@/components/StatusChip";
import { accountScope } from "@/lib/account";
import { erpInStoreOrders, type InStoreOrder } from "@/lib/erp/accounts";
import { db } from "@/lib/db";
import { syncErpContactLater } from "@/lib/erp-contact";
import { formatShortDate, KES_NUMBER } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { CANCELLED, DONE, IN_PROGRESS, needsCustomer } from "@/lib/order-view";
import { site } from "@/lib/site";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Orders",
    filters: { all: "All", progress: "In progress", done: "Completed", cancelled: "Cancelled" },
    show: "Show",
    cols: { order: "Order", date: "Date", items: "Items", channel: "Channel", total: "Total (KES)", status: "Status" },
    online: "Online",
    inShop: "In shop",
    paid: { paid: "Paid", part_paid: "Part paid", unpaid: "Not paid" },
    empty: "No orders here yet.",
    shop: "Shop laptops",
    next: { pay: "Pay now", collect: "Collection details", call: "Call us" },
  },
  sw: {
    title: "Oda",
    filters: { all: "Zote", progress: "Zinaendelea", done: "Zimekamilika", cancelled: "Zimesitishwa" },
    show: "Onyesha",
    cols: { order: "Oda", date: "Tarehe", items: "Bidhaa", channel: "Njia", total: "Jumla (KES)", status: "Hali" },
    online: "Mtandaoni",
    inShop: "Dukani",
    paid: { paid: "Imelipwa", part_paid: "Imelipwa sehemu", unpaid: "Haijalipwa" },
    empty: "Bado hakuna oda hapa.",
    shop: "Nunua laptop",
    next: { pay: "Lipa sasa", collect: "Maelezo ya kuchukua", call: "Tupigie" },
  },
});
type Filter = keyof typeof T.en.filters;

export async function generateMetadata({ params }: PageProps<"/[lang]/account/orders">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Orders and order detail (A3.2). Purchases made in a Deed shop come from the ERP (GET /customers/{id}/orders) once the account is verified. */
export default async function OrdersPage({ params, searchParams }: PageProps<"/[lang]/account/orders">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const FILTERS = t.filters;
  const { session, orderWhere } = await accountScope("/account/orders");
  const raw = (await searchParams).show;
  const filter: Filter = typeof raw === "string" && raw in FILTERS ? (raw as Filter) : "all";
  const states = filter === "progress" ? IN_PROGRESS : filter === "done" ? DONE : filter === "cancelled" ? CANCELLED : undefined;
  const [orders, contact] = await Promise.all([
    db.order.findMany({ where: { ...orderWhere, ...(states ? { state: { in: states } } : {}) }, orderBy: { createdAt: "desc" }, include: { items: true }, take: 100 }),
    db.customer.findUnique({ where: { id: session.customerId }, select: { erpContactId: true } }),
  ]);
  // Shop purchases are finished sales: they show under All and Completed, and only to a verified session (§9).
  const shop = session.fullAccess && contact?.erpContactId && (filter === "all" || filter === "done") ? await erpInStoreOrders(contact.erpContactId) : [];
  // The ERP no longer knows that contact as this person's (e.g. it was a company's record): link the account again.
  if (shop === null) {
    await db.customer.updateMany({ where: { id: session.customerId, erpContactId: contact?.erpContactId }, data: { erpContactId: null } });
    syncErpContactLater(session.customerId);
  }
  const inShop: InStoreOrder[] = shop ?? [];
  type Row = { at: number; online?: (typeof orders)[number]; shop?: InStoreOrder };
  const rows: Row[] = [...orders.map((o): Row => ({ at: o.createdAt.getTime(), online: o })), ...inShop.map((o): Row => ({ at: Date.parse(`${o.date}T12:00:00+03:00`), shop: o }))].sort(
    // What needs the customer (pay, collect, a failed delivery) comes first, then newest first.
    (a, b) => Number(!!b.online && needsCustomer(b.online.state)) - Number(!!a.online && needsCustomer(a.online.state)) || b.at - a.at,
  );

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
      {rows.length ? (
        <div className="table-wrap" tabIndex={0}>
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
              {rows.map(({ online: o, shop }) =>
                o ? (
                  <tr key={o.id}>
                    <td>
                      <Link href={o.state === "AWAITING_PAYMENT" ? `/checkout/status/${o.number}` : `/orders/${o.number}`}>
                        <strong>{o.number}</strong>
                      </Link>
                    </td>
                    <td>{formatShortDate(o.createdAt, lang)}</td>
                    <td>
                      {o.items[0]?.name.split(" · ")[0]}
                      {o.items.length > 1 ? ` +${o.items.length - 1}` : ""}
                    </td>
                    <td>{t.online}</td>
                    <td>
                      <strong>{KES_NUMBER.format(o.total)}</strong>
                    </td>
                    <td>
                      <StatusChip state={o.state} />
                      {o.state === "AWAITING_PAYMENT" ? (
                        <Link href={`/checkout/status/${o.number}`} className="status-next">{t.next.pay} ›</Link>
                      ) : o.state === "READY_TO_COLLECT" || o.state === "UNCOLLECTED" ? (
                        <Link href={`/orders/${o.number}`} className="status-next">{t.next.collect} ›</Link>
                      ) : o.state === "DELIVERY_FAILED" ? (
                        <a href={`tel:${site.phoneCall}`} className="status-next">{t.next.call} ›</a>
                      ) : null}
                    </td>
                  </tr>
                ) : shop ? (
                  <tr key={shop.id}>
                    <td>
                      <strong>{shop.number}</strong>
                    </td>
                    <td>{formatShortDate(new Date(`${shop.date}T12:00:00+03:00`), lang)}</td>
                    <td>
                      {shop.lines[0]?.name}
                      {shop.lines[0]?.serialEnd ? ` (…${shop.lines[0].serialEnd})` : ""}
                      {shop.lines.length > 1 ? ` +${shop.lines.length - 1}` : ""}
                    </td>
                    <td>{t.inShop}</td>
                    <td>
                      <strong>{KES_NUMBER.format(shop.total)}</strong>
                    </td>
                    <td>
                      <span className={`status-chip tone-${shop.status === "paid" ? "success" : "warning"}`}>{t.paid[shop.status]}</span>
                    </td>
                  </tr>
                ) : null,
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
