import { termText } from "@/lib/term";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { HoldTimer } from "@/components/checkout/HoldTimer";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { getLocations } from "@/lib/erp/client";
import { cardCheckoutUrlAllowed } from "@/lib/erp/commerce";
import { formatKes } from "@/lib/format";
import { getImageProps } from "@/lib/image";
import { site } from "@/lib/site";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

// The layout adds " · Deed Technologies".
export const metadata: Metadata = { title: "Pay", robots: { index: false } };

const tick = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>;
const icon = (d: string) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/**
 * The last checkout step when paying by card: Deed's own page around Pesapal's
 * payment form. Pesapal's form loads from Pesapal in a frame and keeps its own
 * look; everything around it is the shop's: the steps, the hold countdown, the
 * order and the help. Card numbers and PINs are typed into Pesapal's form only.
 * When Pesapal is done it returns to /api/card-return, which takes the customer
 * on to the order's status page; the payment counts only once the ERP has
 * confirmed it with Pesapal.
 */
export default async function CardPayPage({ params }: PageProps<"/[lang]/checkout/card/[number]">) {
  const { number } = await params;
  const session = await requireSession(`/checkout/card/${number}`);
  const order = await db.order.findFirst({
    where: { number, customerId: session.customerId },
    include: { payments: { where: { method: "CARD" }, orderBy: { createdAt: "desc" }, take: 1 }, items: { orderBy: { id: "asc" } } },
  });
  if (!order) notFound();
  const pay = order.payments[0];
  // Paid, ended or not a card order: the status page says where it stands.
  if (!pay || pay.status !== "PENDING" || !pay.checkoutUrl || !cardCheckoutUrlAllowed(pay.checkoutUrl)) redirect(`/checkout/status/${number}`);

  const loc = order.collectionPointId ? (await getLocations().catch(() => [])).find((l) => l.id === order.collectionPointId) : undefined;
  const holdUntil = (order.holdExpiresAt ?? order.priceValidUntil)?.toISOString();
  const units = order.items.reduce((n, i) => n + i.quantity, 0);
  const whatsapp = `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(`Hi Deed, I need help paying for order ${order.number}.`)}`;

  return (
    <div className="card-pay">
      <div className="container">
        <ol className="card-pay__steps" aria-label="Checkout steps">
          <li className="is-done"><span>{tick}</span>Cart</li>
          <li className="is-done"><span>{tick}</span>Details</li>
          <li className="is-on" aria-current="step"><span>3</span>Pay</li>
        </ol>

        <div className="card-pay__grid">
          <section className="card-pay__main" aria-labelledby="card-pay-title">
            <header className="card-pay__head">
              <div>
                <p className="card-pay__kicker">Last step · order {order.number}</p>
                <h1 id="card-pay-title" className="card-pay__title">Pay {formatKes(pay.amount)}</h1>
              </div>
              {holdUntil ? <HoldTimer until={holdUntil} /> : null}
            </header>

            <div className="card-pay__panel">
              <div className="card-pay__bar">
                {icon("M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z M9 12l2 2 4-4")}
                <span><strong>Pesapal secure payment.</strong> Deed never sees your card number or PIN.</span>
                <span className="card-pay__bar-tag">Licensed by CBK</span>
              </div>
              <div className="card-pay__frame-wrap">
                <p className="card-pay__loading" aria-hidden="true">Loading Pesapal&apos;s secure form…</p>
                <iframe
                  className="card-pay__frame"
                  src={pay.checkoutUrl}
                  title="Pesapal secure payment form"
                  allow="payment"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            </div>

            <ul className="card-pay__fine">
              <li>{icon("M5 12l5 5 9-10")}Pay by card, M-Pesa or Airtel Money on Pesapal&apos;s form.</li>
              <li>{icon("M12 8v4m0 4h.01M12 3a9 9 0 100 18 9 9 0 000-18z")}Nothing is charged if you close this page before paying.</li>
              <li>{icon("M14 3h7v7M10 14L21 3M21 14v7H3V3h7")}<a className="text-link" href={pay.checkoutUrl} target="_top" rel="noopener">Form not loading? Open it on Pesapal</a></li>
            </ul>
          </section>

          <aside className="card-pay__side" aria-label="Your order">
            <div className="card-pay__card">
              <p className="card-pay__label">Your order · {units} item{units === 1 ? "" : "s"}</p>
              <ul className="card-pay__items">
                {order.items.map((i) => (
                  <li key={i.id}>
                    <span className="card-pay__thumb">{i.imageUrl ? <img {...getImageProps({ src: i.imageUrl, alt: "", width: 52, height: 52, sizes: "52px" }).props} alt="" /> : icon("M4 5h16v11H4z M9 20h6 M12 16v4")}</span>
                    <span className="card-pay__item">
                      <span className="card-pay__item-name">{i.name}</span>
                      <span className="card-pay__item-meta">
                        {i.quantity > 1 ? `Qty ${i.quantity} · ` : ""}
                        {i.warrantyMonths > 0 ? `${termText(i.warrantyMonths)} warranty` : "Tested by Deed"}
                      </span>
                    </span>
                    <span className="card-pay__price">{formatKes(i.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <dl className="card-pay__sums">
                <div><dt>Items</dt><dd>{formatKes(order.subtotal)}</dd></div>
                {order.discount > 0 ? <div><dt>Discount</dt><dd>−{formatKes(order.discount)}</dd></div> : null}
                <div><dt>{order.fulfilment === "DELIVERY" ? "Delivery" : "Collect at the shop"}</dt><dd>{order.deliveryFee > 0 ? formatKes(order.deliveryFee) : "Free"}</dd></div>
                {order.vatAmount ? <div><dt>VAT (16%)</dt><dd>{formatKes(order.vatAmount)}</dd></div> : null}
                <div className="card-pay__total"><dt>To pay</dt><dd>{formatKes(pay.amount)}</dd></div>
              </dl>
            </div>

            <ul className="card-pay__card card-pay__facts">
              <li>{icon("M7 3h10v18l-3-2-2 2-2-2-3 2z M10 8h4 M10 12h4")}<span><strong>KRA eTIMS tax invoice</strong> sent to {maskPhone(order.contactPhone)}</span></li>
              {order.fulfilment === "DELIVERY"
                ? <li>{icon("M3 7h11v9H3z M14 10h4l3 3v3h-7 M7 19a2 2 0 100-4 2 2 0 000 4z M17 19a2 2 0 100-4 2 2 0 000 4z")}<span><strong>Delivered</strong> to your address</span></li>
                : <li>{icon("M12 21s-7-6-7-11a7 7 0 1114 0c0 5-7 11-7 11z M12 12a2 2 0 100-4 2 2 0 000 4z")}<span><strong>Collect</strong> at {loc?.name ?? "the Deed shop"}</span></li>}
              <li>{icon("M4 20l1.5-4A8 8 0 1112 20a8 8 0 01-4-1z")}<span><a className="text-link" href={whatsapp} target="_blank" rel="noopener">Need help? WhatsApp us</a></span></li>
            </ul>

            <a className="btn btn-outline btn-block card-pay__other" href={`/checkout/status/${order.number}`}>Pay another way</a>
          </aside>
        </div>
      </div>
    </div>
  );
}
