import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { StatusChip } from "@/components/StatusChip";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { getLocations } from "@/lib/erp/client";
import { formatKes, formatLongDate } from "@/lib/format";
import { IN_PROGRESS } from "@/lib/order-view";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });

/**
 * Account overview (A3.1): lead with the one thing the customer must do next,
 * then everything else that is waiting on them.
 */
export default async function AccountPage() {
  const { session, orderWhere } = await accountScope("/account");
  const c = session.customer;
  const orders = await db.order.findMany({
    where: { ...orderWhere, state: { notIn: ["CANCELLED"] } },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { items: true },
  });
  const now = orders.find((o) => o.state === "READY_TO_COLLECT") ?? orders.find((o) => IN_PROGRESS.includes(o.state) && o.state !== "AWAITING_PAYMENT") ?? orders.find((o) => o.state === "AWAITING_PAYMENT" && o.holdExpiresAt && o.holdExpiresAt.getTime() > Date.now());
  const locations = await getLocations().catch(() => []);
  const pointOf = (id: string | null) => locations.find((l) => l.id === id)?.name.split(",")[0];
  const paidOrders = orders.filter((o) => o.paidAt);
  const devices = paidOrders.flatMap((o) => o.items.filter((i) => i.sellingMode === "DEED_RENEWED" || i.warrantyMonths > 0).map((i) => ({ ...i, paidAt: o.paidAt!, number: o.number })));
  const covered = devices.filter((d) => d.paidAt.getTime() + d.warrantyMonths * 30.44 * 86_400_000 > Date.now());
  const nextEnd = covered.map((d) => new Date(d.paidAt.getTime() + d.warrantyMonths * 30.44 * 86_400_000)).sort((a, b) => a.getTime() - b.getTime())[0];

  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account" />
      {!session.fullAccess ? (
        <p className="notice notice-warning" style={{ marginBottom: 20 }}>
          We&apos;re showing only what you&apos;ve done since signing in. <Link href="/account/verify">Confirm a past order</Link> to see your full history.
        </p>
      ) : null}

      {now ? (
        <Link href={now.state === "AWAITING_PAYMENT" ? `/checkout/status/${now.number}` : `/orders/${now.number}`} className="happening card">
          {now.collectionCode ? <span className="happening-code">{now.collectionCode}</span> : <span className="happening-icon"><Icon name={now.state === "AWAITING_PAYMENT" ? "mobile-screen-button" : "truck-fast"} /></span>}
          <span className="happening-text">
            <span className="eyebrow">Happening now</span>
            <strong>
              {now.state === "READY_TO_COLLECT"
                ? `${now.items[0]?.name.split(" · ")[0]} is ready at ${pointOf(now.collectionPointId) ?? "your collection point"}`
                : now.state === "AWAITING_PAYMENT"
                  ? `Finish paying for order ${now.number}`
                  : `Order ${now.number}: ${now.items[0]?.name.split(" · ")[0]}`}
            </strong>
            <span className="t-small t-muted">
              {now.state === "READY_TO_COLLECT" && now.collectBy ? `Held until ${now.collectBy.toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })} · show this code when you collect` : <StatusChip state={now.state} />}
            </span>
          </span>
          <span className="btn btn-secondary">{now.state === "READY_TO_COLLECT" ? "Show my pass" : now.state === "AWAITING_PAYMENT" ? "Pay now" : "Track order"}</span>
        </Link>
      ) : null}

      <div className="account-cards">
        <div className="card account-card">
          <p className="eyebrow card-eyebrow">
            Warranty <Icon name="shield-halved" />
          </p>
          <p className="account-big">{covered.length}</p>
          <p className="t-small t-body2">{covered.length ? `devices covered · next ends ${formatLongDate(nextEnd!)}` : "devices covered by a Deed warranty"}</p>
          <Link href="/help#warranty" className="text-link">
            How claims work ›
          </Link>
        </div>
        <div className="card account-card">
          <p className="eyebrow card-eyebrow">
            Orders <Icon name="box-open" />
          </p>
          <p className="account-big">{orders.filter((o) => IN_PROGRESS.includes(o.state)).length}</p>
          <p className="t-small t-body2">in progress</p>
          <Link href="/account/orders" className="text-link">
            All orders ›
          </Link>
        </div>
        <div className="card account-card">
          <p className="eyebrow card-eyebrow">
            Help <Icon name="headset" />
          </p>
          <p className="account-big" style={{ fontSize: 22 }}>
            Repairs and returns
          </p>
          <p className="t-small t-body2">Returns and repair requests move online in the next step of this phase.</p>
          <Link href="/help#returns" className="text-link">
            Returns policy ›
          </Link>
        </div>
      </div>

      <div className="account-lists">
        <section className="card account-list">
          <div className="section-head" style={{ marginBottom: 8 }}>
            <h2 className="t-h3">Recent orders</h2>
            <Link href="/account/orders" className="text-link">
              All orders ›
            </Link>
          </div>
          {orders.length ? (
            <ul>
              {orders.slice(0, 4).map((o) => (
                <li key={o.id}>
                  <Link href={o.state === "AWAITING_PAYMENT" ? `/checkout/status/${o.number}` : `/orders/${o.number}`}>
                    <strong>
                      {o.items[0]?.name}
                      {o.items.length > 1 ? ` +${o.items.length - 1}` : ""}
                    </strong>
                    <span className="t-small t-muted">
                      {o.number} · {shortDate(o.createdAt)} · {formatKes(o.total)}
                    </span>
                  </Link>
                  <StatusChip state={o.state} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">
              No orders yet. <Link href="/c/laptops">Find a tested laptop ›</Link>
            </p>
          )}
        </section>
        <section className="card account-list">
          <div className="section-head" style={{ marginBottom: 8 }}>
            <h2 className="t-h3">My devices</h2>
          </div>
          {devices.length ? (
            <ul>
              {devices.slice(0, 4).map((d) => (
                <li key={d.id}>
                  <span>
                    <strong>{d.name.split(" · ")[0]}</strong>
                    <span className="t-small t-muted">
                      {d.warrantyMonths ? `Warranty to ${formatLongDate(new Date(d.paidAt.getTime() + d.warrantyMonths * 30.44 * 86_400_000))}` : "No warranty"}
                      {d.serialMasked ? ` · S/N ${d.serialMasked}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">Devices you buy from Deed appear here with their warranty.</p>
          )}
        </section>
      </div>
    </div>
  );
}
