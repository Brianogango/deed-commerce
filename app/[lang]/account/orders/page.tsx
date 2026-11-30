import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { StatusChip } from "@/components/StatusChip";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { KES_NUMBER } from "@/lib/format";
import { CANCELLED, DONE, IN_PROGRESS } from "@/lib/order-view";

export const metadata: Metadata = { title: "Orders", robots: { index: false } };

const FILTERS = { all: "All", progress: "In progress", done: "Completed", cancelled: "Cancelled" } as const;
type Filter = keyof typeof FILTERS;

/** Orders and order detail (A3.2). In-store orders join this list when the ERP sends them (customer orders endpoint, to agree). */
export default async function OrdersPage({ searchParams }: PageProps<"/[lang]/account/orders">) {
  const { session, orderWhere } = await accountScope("/account/orders");
  const raw = (await searchParams).show;
  const filter: Filter = typeof raw === "string" && raw in FILTERS ? (raw as Filter) : "all";
  const states = filter === "progress" ? IN_PROGRESS : filter === "done" ? DONE : filter === "cancelled" ? CANCELLED : undefined;
  const orders = await db.order.findMany({ where: { ...orderWhere, ...(states ? { state: { in: states } } : {}) }, orderBy: { createdAt: "desc" }, include: { items: true }, take: 100 });

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/orders" />
      <h2 className="t-h2" style={{ marginBottom: 12 }}>
        Orders
      </h2>
      <nav className="chips" aria-label="Show" style={{ marginBottom: 16 }}>
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Link key={f} href={f === "all" ? "/account/orders" : `/account/orders?show=${f}`} className={`chip chip-sm${filter === f ? " is-selected" : ""}`} aria-current={filter === f ? "page" : undefined}>
            {FILTERS[f]}
          </Link>
        ))}
      </nav>
      {orders.length ? (
        <div className="table-wrap">
          <table className="table orders-table">
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Date</th>
                <th scope="col">Items</th>
                <th scope="col">Channel</th>
                <th scope="col">Total (KES)</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={o.state === "AWAITING_PAYMENT" ? `/checkout/status/${o.number}` : `/orders/${o.number}`}>
                      <strong>{o.number}</strong>
                    </Link>
                  </td>
                  <td>{o.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" })}</td>
                  <td>
                    {o.items[0]?.name.split(" · ")[0]}
                    {o.items.length > 1 ? ` +${o.items.length - 1}` : ""}
                  </td>
                  <td>Online</td>
                  <td>
                    <strong>{KES_NUMBER.format(o.total)}</strong>
                  </td>
                  <td>
                    <StatusChip state={o.state} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="state">
          <p>No orders here yet.</p>
          <Link href="/c/laptops" className="btn btn-secondary">
            Shop laptops
          </Link>
        </div>
      )}
    </div>
  );
}
