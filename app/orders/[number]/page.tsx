import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";

import { Icon } from "@/components/Icon";
import { MockAdvance } from "@/components/MockAdvance";
import { NewCodeButton } from "@/components/NewCodeButton";
import { accountScope } from "@/lib/account";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { getLocations, isMockMode } from "@/lib/erp/client";
import { formatKes, formatLongDate } from "@/lib/format";
import { STATE_LABEL, stepIndex, stepsFor } from "@/lib/order-view";
import { maskReceipt } from "@/lib/orders";
import { warrantyFor } from "@/lib/warranty";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
const dayTime = (d: Date) => d.toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });

/**
 * Confirmation, tracking and the collection pass (A2.7). The code was sent by
 * SMS to the phone on the order; agents never see it, they check it on
 * hand-over. The QR carries only the order number.
 */
export default async function OrderPage({ params }: PageProps<"/orders/[number]">) {
  const { number } = await params;
  const { orderWhere } = await accountScope(`/orders/${number}`);
  const order = await db.order.findFirst({
    where: { ...orderWhere, number },
    include: { items: { include: { review: { select: { status: true } } } }, payments: { orderBy: { createdAt: "desc" } }, events: { orderBy: { occurredAt: "asc" } } },
  });
  if (!order) notFound();
  if (["AWAITING_VENDOR_CONFIRMATION", "UNAVAILABLE"].includes(order.state)) redirect(`/orders/${number}/pay`);
  if (order.state === "AWAITING_PAYMENT") redirect(order.priceValidUntil && !order.payments.some((p) => p.status === "PENDING") ? `/orders/${number}/pay` : `/checkout/status/${number}`);

  const location = order.collectionPointId ? (await getLocations().catch(() => [])).find((l) => l.id === order.collectionPointId) : undefined;
  const pointName = location?.name.split(",")[0] ?? "the collection point";
  const steps = stepsFor(order.fulfilment, pointName);
  const current = stepIndex(steps, order.state);
  const paid = order.payments.find((p) => p.status === "BOOKED");
  const handedOver = order.events.find((e) => e.state === "COLLECTED" || e.state === "DELIVERED")?.occurredAt ?? null;
  const longest = [...order.items].sort((a, b) => b.warrantyMonths - a.warrantyMonths)[0];
  const warranty = longest ? warrantyFor(longest, handedOver) : null;
  const qr = await QRCode.toString(`DEED-ORDER:${order.number}`, { type: "svg", margin: 0, color: { dark: "#20164D", light: "#00000000" } });
  const isPaidish = current >= 0;
  const eventFor = (i: number) => [...order.events].reverse().find((e) => steps[i]!.states.includes(e.state));
  const showPass = order.fulfilment === "COLLECT" && isPaidish && !["COLLECTED", "COMPLETED"].includes(order.state);

  const pass = showPass ? (
    <div className="pass">
      <div className="pass-top">
        <p className="eyebrow">Collection pass · {order.number}</p>
        {order.collectionCode ? (
          <p className="pass-code" aria-label={`Collection code ${order.collectionCode.split("").join(" ")}`}>
            {order.collectionCode}
          </p>
        ) : (
          <p className="pass-wait">Your code arrives by SMS when it&apos;s ready</p>
        )}
        <p className="t-small">
          {order.collectionCode && order.collectBy ? `Ready now · held until ${dayTime(order.collectBy)}` : order.readyAt ? `Ready from ${dayTime(order.readyAt)} · after the upgrade` : "Ready today · we'll SMS you"}
        </p>
      </div>
      <div className="pass-body">
        <div>
          <strong>{location?.name ?? "Collection point"}</strong>
          <p className="t-small t-body2">{location?.address}</p>
          <p className="t-small t-body2">{location?.hours.map((h) => `${h.days} ${h.hours}`).join(" · ")}</p>
        </div>
        <span className="pass-qr" role="img" aria-label={`QR code for order ${order.number}`} dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="notice notice-info pass-note">Give the code only when the {order.items.some((i) => i.sellingMode === "DEED_RENEWED") ? "laptop" : "item"} is in your hands.</p>
        {order.collectionCode ? (
          <div className="pass-note">
            <NewCodeButton number={order.number} />
          </div>
        ) : null}
      </div>
      <div className="pass-links">
        {location ? (
          <a className="text-link" href={`https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`} rel="noopener">
            <Icon name="location-dot" /> Directions ›
          </a>
        ) : null}
        <a className="text-link" href={whatsappLink(`I'm sending you to collect my Deed order ${order.number} at ${location?.name ?? "the collection point"}. Bring ID.`)}>
          Send to someone ›
        </a>
      </div>
    </div>
  ) : null;

  return (
    <div className="container order-page">
      <div className="order-pass-col">{pass}</div>
      <div className="order-main">
        <h1 className="order-head">
          <span className="outcome-mark ok small">
            <Icon name="check" />
          </span>
          {order.state === "PAID_NEEDS_RESOLUTION" ? "Payment received" : ["COLLECTED", "DELIVERED", "COMPLETED"].includes(order.state) ? "It's yours." : "Paid. It's yours."}
        </h1>
        <p className="t-body2">
          {paid?.mpesaReceipt ? `M-Pesa ${maskReceipt(paid.mpesaReceipt)} confirmed${order.paidAt ? ` at ${time(order.paidAt)}` : ""}. ` : paid?.method === "CARD" ? `Card${paid.cardSummary ? ` (${paid.cardSummary})` : ""} payment confirmed${order.paidAt ? ` at ${time(order.paidAt)}` : ""}. ` : ""}
          Your eTIMS receipt is on its way to {maskPhone(order.contactPhone)}.
        </p>
        {order.state === "PAID_NEEDS_RESOLUTION" ? (
          <p className="notice notice-warning">Your payment arrived after the hold ended and the unit had sold. We&apos;ll offer an equivalent unit or a refund within one business day.</p>
        ) : null}
        <dl className="summary-tiles order-tiles">
          <div>
            <dt>Order</dt>
            <dd>{order.number}</dd>
          </div>
          <div>
            <dt>Paid</dt>
            <dd>{formatKes(order.total)}</dd>
          </div>
          <div>
            <dt>Warranty to</dt>
            <dd>{warranty?.endsAt ? formatLongDate(warranty.endsAt) : warranty?.status === "pending" ? "Starts on collection" : "—"}</dd>
          </div>
        </dl>

        <p className="eyebrow" style={{ marginTop: 28 }}>
          Where it is
        </p>
        <ol className="route">
          {steps.map((s, i) => {
            const ev = eventFor(i);
            const status = i < current ? "done" : i === current ? (i === steps.length - 1 ? "done" : "now") : "next";
            return (
              <li key={s.key} className={`route-step is-${status}`}>
                <span className="route-dot">{status === "done" ? <Icon name="check" /> : i + 1}</span>
                <div>
                  <strong>{s.title}</strong>
                  <span className="t-small t-muted">{ev?.note ?? s.hint}</span>
                </div>
                <span className="t-small t-muted">{ev ? time(ev.occurredAt) : status === "now" ? "now" : ""}</span>
              </li>
            );
          })}
        </ol>

        <h2 className="t-h3" style={{ margin: "28px 0 12px" }}>
          In this order
        </h2>
        <ul className="order-items">
          {order.items.map((it) => (
            <li key={it.id} className="card">
              <span>
                {it.productPath ? <Link href={it.productPath}>{it.name}</Link> : <strong>{it.name}</strong>}
                <span className="t-small t-muted">
                  {[it.keySpecs, it.serialMasked ? `S/N ${it.serialMasked}` : null, it.quantity > 1 ? `Qty ${it.quantity}` : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="order-item-end">
                <span className="price">{formatKes(it.lineTotal)}</span>
                {/* Reviews open once the order was collected or delivered (verified buyers only, §12). */}
                {handedOver && it.refundedQuantity < it.quantity ? (
                  it.review ? (
                    <span className="t-small t-muted">{it.review.status === "PUBLISHED" ? "Reviewed" : it.review.status === "PENDING" ? "Review being checked" : "Review not published"}</span>
                  ) : (
                    <Link className="t-small" href={`/account/reviews/new?item=${it.id}`}>
                      Write a review
                    </Link>
                  )
                ) : null}
              </span>
            </li>
          ))}
          {order.deliveryFee ? (
            <li className="card">
              <span>Nairobi delivery</span>
              <span className="price">{formatKes(order.deliveryFee)}</span>
            </li>
          ) : null}
        </ul>
        <p className="t-small t-muted" style={{ marginTop: 12 }}>
          Status: {STATE_LABEL[order.state]} · <Link href="/account/orders">All orders</Link> ·{" "}
          {["COLLECTED", "DELIVERED", "COMPLETED", "PARTLY_REFUNDED", "RETURN_REQUESTED"].includes(order.state) ? <Link href={`/account/returns/new?order=${order.number}`}>Return an item</Link> : <Link href="/help#returns">Returns and refunds</Link>}
        </p>
        {isMockMode() && process.env.SITE_ENV !== "production" ? <MockAdvance number={order.number} /> : null}
      </div>
    </div>
  );
}
