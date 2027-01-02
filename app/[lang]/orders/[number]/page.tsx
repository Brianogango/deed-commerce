import { waitForConfirmation } from "@/lib/express";
import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";

import { Icon } from "@/components/Icon";
import { MockAdvance } from "@/components/MockAdvance";
import { NewCodeButton } from "@/components/NewCodeButton";
import { accountScope } from "@/lib/account";
import { orderAccess } from "@/lib/guest-checkout";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { getLocations, isMockMode } from "@/lib/erp/client";
import { formatKes, formatLongDate } from "@/lib/format";
import { STATE_LABEL, STATE_LABEL_SW, stepIndex, stepsFor } from "@/lib/order-view";
import { maskReceipt } from "@/lib/orders";
import { warrantyFor } from "@/lib/warranty";
import { whatsappLink } from "@/lib/site";
import { pageMeta } from "@/lib/i18n";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/orders/[number]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.order.metaTitle, ...pageMeta(lang, `/orders/${(await params).number}`), robots: { index: false } };
}

const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
const dayTime = (d: Date, lang: "en" | "sw" = "en") => d.toLocaleString(lang === "sw" ? "sw-KE" : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });

/**
 * Confirmation, tracking and the collection pass (A2.7). The code was sent by
 * SMS to the phone on the order; agents never see it, they check it on
 * hand-over. The QR carries only the order number.
 */
export default async function OrderPage({ params, searchParams }: PageProps<"/[lang]/orders/[number]">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.order;
  const { number } = await params;
  // A guest's order opens from the browser that placed it or the signed link in the SMS (?k=).
  const k = (await searchParams).k;
  const key = typeof k === "string" ? k : null;
  const access = await orderAccess(number, key);
  const { orderWhere } = access?.guest ? { orderWhere: { customerId: access.customerId, guestCheckout: true } } : await accountScope(`/orders/${number}`);
  const keep = access?.guest && key ? `?k=${encodeURIComponent(key)}` : "";
  const order = await db.order.findFirst({
    where: { ...orderWhere, number },
    include: { items: { include: { review: { select: { status: true } } } }, payments: { orderBy: { createdAt: "desc" } }, events: { orderBy: { occurredAt: "asc" } } },
  });
  if (!order) notFound();
  if (["AWAITING_VENDOR_CONFIRMATION", "UNAVAILABLE"].includes(order.state)) redirect(`/orders/${number}/pay`);
  // Pay later: the partner's application and the deposit have their own page (A3.8).
  if (order.state === "AWAITING_PAYMENT" && (await db.financingApplication.findUnique({ where: { orderId: order.id }, select: { id: true } }))) redirect(`/account/financing?order=${number}`);
  if (order.state === "AWAITING_PAYMENT") redirect(order.priceValidUntil && !order.payments.some((p) => p.status === "PENDING") ? `/orders/${number}/pay` : `/checkout/status/${number}${keep}`);

  const location = order.collectionPointId ? (await getLocations().catch(() => [])).find((l) => l.id === order.collectionPointId) : undefined;
  const pointName = location?.name.split(",")[0] ?? "the collection point";
  const steps = stepsFor(order.fulfilment, pointName, lang);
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
        <p className="eyebrow">{t.passEyebrow(order.number)}</p>
        {order.collectionCode ? (
          <p className="pass-code" aria-label={t.codeLabel(order.collectionCode.split("").join(" "))}>
            {order.collectionCode}
          </p>
        ) : (
          <p className="pass-wait">{t.codeWait}</p>
        )}
        <p className="t-small">
          {order.collectionCode && order.collectBy ? t.readyNow(dayTime(order.collectBy, lang)) : order.readyAt ? t.readyFrom(dayTime(order.readyAt, lang)) : order.items.some(i => i.sellingMode === "NEW_VENDOR" || i.sellingMode === "VENDOR_REFURBISHED") ? waitForConfirmation(lang) : t.readyToday}
        </p>
      </div>
      <div className="pass-body">
        <div>
          <strong>{location?.name ?? t.collectionPoint}</strong>
          <p className="t-small t-body2">{location?.address}</p>
          <p className="t-small t-body2">{location?.hours.map((h) => `${h.days} ${h.hours}`).join(" · ")}</p>
          {order.collectorName ? <p className="t-small"><strong>{t.collectedBy(order.collectorName)}</strong></p> : null}
        </div>
        <span className="pass-qr" role="img" aria-label={t.qr(order.number)} dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="notice notice-info pass-note">{t.giveCode(order.items.some((i) => i.sellingMode === "DEED_RENEWED"))}</p>
        {order.collectionCode ? (
          <div className="pass-note">
            <NewCodeButton number={order.number} t={{ sent: t.newCodeSent, sending: t.sending, lost: t.lostSms }} />
          </div>
        ) : null}
      </div>
      <div className="pass-links">
        {location ? (
          <a className="text-link" href={`https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`} rel="noopener">
            <Icon name="location-dot" /> {t.directions}
          </a>
        ) : null}
        <a className="text-link" href={whatsappLink(t.sendMessage(order.number, location?.name ?? t.theCollectionPoint))}>
          {t.sendTo}
        </a>
      </div>
    </div>
  ) : null;

  return (
    <div className="container order-page">
      <div className="order-pass-col">{pass}</div>
      <div className="order-main">
        {/* Back to the list: the only link was a small one under the items, off screen on most orders. */}
        <Link href="/account/orders" className="back-link" style={{ marginTop: 0 }}>
          <Icon name="chevron-left" /> {t.allOrders}
        </Link>
        <h1 className="order-head">
          <span className="outcome-mark ok small">
            <Icon name="check" />
          </span>
          {order.state === "PAID_NEEDS_RESOLUTION" ? t.paymentReceived : ["COLLECTED", "DELIVERED", "COMPLETED"].includes(order.state) ? t.itsYours : t.paidYours}
        </h1>
        <p className="t-body2">
          {paid?.mpesaReceipt ? t.mpesaConfirmed(maskReceipt(paid.mpesaReceipt), order.paidAt ? time(order.paidAt) : "") : paid?.method === "CARD" ? t.cardConfirmed(paid.cardSummary ?? "", order.paidAt ? time(order.paidAt) : "") : ""}
          {/* The tax receipt follows by message after payment; once the order is handed over that line is old news. */}
          {handedOver ? null : t.receiptOnWay(maskPhone(order.contactPhone))}
        </p>
        {/* The receipt was only on the page shown straight after paying; a customer coming back later had no way to get it. */}
        {paid ? (
          <p style={{ marginTop: 8 }}>
            <a className="text-link" href={`/api/orders/${encodeURIComponent(order.number)}/receipt${keep}`}>
              <Icon name="download" /> {t.downloadReceipt}
            </a>
          </p>
        ) : null}
        {order.state === "PAID_NEEDS_RESOLUTION" ? (
          <p className="notice notice-warning">{t.lateNote}</p>
        ) : null}
        <dl className="summary-tiles order-tiles">
          <div>
            <dt>{t.order}</dt>
            <dd>{order.number}</dd>
          </div>
          <div>
            <dt>{t.paid}</dt>
            <dd>{formatKes(order.total)}</dd>
          </div>
          <div>
            <dt>{t.warrantyTo}</dt>
            <dd>{warranty?.endsAt ? formatLongDate(warranty.endsAt, lang) : warranty?.status === "pending" ? t.startsOnCollection : "—"}</dd>
          </div>
        </dl>

        <p className="eyebrow" style={{ marginTop: 28 }}>
          {t.whereItIs}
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
                  <span className="t-small t-muted">{translateMessage(ev?.note ?? undefined, lang) ?? s.hint}</span>
                </div>
                <span className="t-small t-muted">{ev ? time(ev.occurredAt) : status === "now" ? t.now : ""}</span>
              </li>
            );
          })}
        </ol>

        <h2 className="t-h3" style={{ margin: "28px 0 12px" }}>
          {t.inThisOrder}
        </h2>
        <ul className="order-items">
          {order.items.map((it) => (
            <li key={it.id} className="card">
              <span>
                {it.productPath ? <Link href={it.productPath}>{it.name}</Link> : <strong>{it.name}</strong>}
                <span className="t-small t-muted">
                  {[it.keySpecs, it.serialMasked ? `S/N ${it.serialMasked}` : null, it.quantity > 1 ? `${t.qty} ${it.quantity}` : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="order-item-end">
                <span className="price">{formatKes(it.lineTotal)}</span>
                {/* Reviews open once the order was collected or delivered (verified buyers only, §12). */}
                {handedOver && it.refundedQuantity < it.quantity ? (
                  it.review ? (
                    <span className="t-small t-muted">{it.review.status === "PUBLISHED" ? t.reviewed : it.review.status === "PENDING" ? t.reviewChecking : t.reviewNotPublished}</span>
                  ) : (
                    <Link className="t-small" href={`/account/reviews/new?item=${it.id}`}>
                      {t.writeReview}
                    </Link>
                  )
                ) : null}
              </span>
            </li>
          ))}
          {order.deliveryFee ? (
            <li className="card">
              <span>{t.delivery}</span>
              <span className="price">{formatKes(order.deliveryFee)}</span>
            </li>
          ) : null}
          {order.vatAmount ? (
            <li className="card">
              <span>{t.vat}</span>
              <span className="price">{formatKes(order.vatAmount)}</span>
            </li>
          ) : null}
        </ul>
        <p className="t-small t-muted" style={{ marginTop: 12 }}>
          {t.status} {(lang === "sw" ? STATE_LABEL_SW : STATE_LABEL)[order.state]} · <Link href="/account/orders">{t.allOrders}</Link> ·{" "}
          {["COLLECTED", "DELIVERED", "COMPLETED", "PARTLY_REFUNDED", "RETURN_REQUESTED"].includes(order.state) ? <Link href={`/account/returns/new?order=${order.number}`}>{t.returnItem}</Link> : <Link href="/help#returns">{t.returns}</Link>}
        </p>
        {isMockMode() && process.env.SITE_ENV !== "production" ? <MockAdvance number={order.number} /> : null}
      </div>
    </div>
  );
}
