import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Icon } from "@/components/Icon";
import { ProductCard } from "@/components/ProductCard";
import { CancelReservationButton, MockVendor, PayByCardButton, PayConfirmedButton } from "@/components/vendor/ConfirmedPay";
import { accountScope } from "@/lib/account";
import { availability } from "@/lib/catalog";
import { db } from "@/lib/db";
import { getProduct, getProducts, isMockMode } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Your reservation", robots: { index: false } };

const when = (d: Date) => d.toLocaleString("en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });

/**
 * Confirm-then-pay (A2.8): reserve, then pay when Deed confirms. Nothing is
 * charged until then, and the confirmed price holds only until the request expires.
 */
export default async function ConfirmThenPayPage({ params }: PageProps<"/[lang]/orders/[number]/pay">) {
  const { number } = await params;
  const { orderWhere } = await accountScope(`/orders/${number}/pay`);
  const order = await db.order.findFirst({ where: { ...orderWhere, number }, include: { items: true, payments: { where: { status: "PENDING" } } } });
  if (!order) notFound();
  if (order.payments.length && order.state === "AWAITING_PAYMENT") redirect(`/checkout/status/${number}`);
  if (!["AWAITING_VENDOR_CONFIRMATION", "AWAITING_PAYMENT", "UNAVAILABLE"].includes(order.state)) redirect(`/orders/${number}`);
  const item = order.items[0]!;
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  const expired = order.state === "AWAITING_PAYMENT" && order.priceValidUntil && order.priceValidUntil.getTime() < Date.now();

  if (order.state === "UNAVAILABLE" || expired) {
    const original = await getProduct(item.erpProductId).catch(() => null);
    const similar = (await getProducts()).filter((p) => p.id !== item.erpProductId && p.categorySlug === original?.categorySlug && availability(p).orderable).slice(0, 2);
    return (
      <div className="container" style={{ maxWidth: 640 }}>
        <h1 className="t-h1" style={{ margin: "16px 0 8px" }}>
          {expired ? "The confirmed price has expired" : `Sorry — our partner no longer has the ${item.name.split(" — ")[0]}.`}
        </h1>
        <p className="t-body2">Nothing was charged.{similar.length ? " Here's what we have in stock instead." : ""}</p>
        {similar.length ? (
          <div className="product-grid" style={{ margin: "18px 0" }}>
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : null}
        <CancelReservationButton number={number} />
      </div>
    );
  }

  if (order.state === "AWAITING_VENDOR_CONFIRMATION") {
    return (
      <div className="container" style={{ maxWidth: 640 }}>
        <span className="status-chip tone-warning" style={{ marginTop: 16 }}>
          Confirm availability
        </span>
        <h1 className="t-h1" style={{ margin: "10px 0 8px" }}>
          Reserved. We&apos;re checking.
        </h1>
        <div className="card reserve-item">
          <span className="mini-well" style={{ display: "grid", placeItems: "center" }}>
            <Icon name="box-open" />
          </span>
          <span>
            <strong>{item.name}</strong>
            <span className="t-small t-muted">
              {formatKes(item.unitPrice)}
              {item.quantity > 1 ? ` × ${item.quantity}` : ""} · order {order.number}
            </span>
          </span>
        </div>
        <p className="t-body2">
          No payment now. We check with our partner within <strong>4 working hours</strong> and send you a payment request by SMS.
        </p>
        <CancelReservationButton number={number} />
        {mock ? <MockVendor number={number} /> : null}
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <h1 className="t-h1" style={{ margin: "16px 0 12px" }}>
        Good news: your {item.name.split(" — ")[0]} is available.
      </h1>
      <div className="card reserve-item">
        <span className="mini-well" style={{ display: "grid", placeItems: "center" }}>
          <Icon name="box-open" />
        </span>
        <span>
          <strong>{item.name}</strong>
          <span className="t-small t-muted">{formatKes(item.unitPrice)}</span>
        </span>
      </div>
      <dl className="outcome-rows card" style={{ margin: "14px 0" }}>
        <div>
          <dt>{order.fulfilment === "DELIVERY" ? "Delivery" : "Collection"}</dt>
          <dd>{order.deliveryFee ? formatKes(order.deliveryFee) : "Free"}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{formatKes(order.total)}</dd>
        </div>
      </dl>
      {order.priceValidUntil ? (
        <p className="notice notice-warning">
          <Icon name="shield-halved" />
          <span>Pay by {when(order.priceValidUntil)} to keep this price.</span>
        </p>
      ) : null}
      <div style={{ marginTop: 16 }}>
        <PayConfirmedButton number={number} label={`Pay ${formatKes(order.total)} by M-Pesa`} />
        <PayByCardButton number={number} />
      </div>
      <p style={{ marginTop: 10 }}>
        <CancelReservationButton number={number} />
      </p>
      <p className="t-small t-muted">
        Questions? <Link href="/help#contact">Contact us</Link>.
      </p>
    </div>
  );
}
