import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cardCheckoutUrlAllowed } from "@/lib/erp/commerce";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Pay by card · Deed Technologies", robots: { index: false } };

/**
 * Paying by card on the shop's own page: Deed's header, the order and the
 * amount, with Pesapal's card form in a frame. Card details are typed into
 * Pesapal's form, never into the shop. When Pesapal is done it returns to
 * /api/card-return, which moves the customer on to the order's status page.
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

  return (
    <div className="container card-pay">
      <div className="card-pay__grid">
        <section className="card card-pay__form" aria-labelledby="card-pay-title">
          <p className="eyebrow">Secure card payment</p>
          <h1 id="card-pay-title" className="t-h2">Pay {formatKes(pay.amount)}</h1>
          <p className="t-body2 card-pay__lede">Enter your card on Pesapal&apos;s secure form below. Deed never sees your card number.</p>
          <iframe
            className="card-pay__frame"
            src={pay.checkoutUrl}
            title="Pesapal secure card payment"
            allow="payment"
            referrerPolicy="strict-origin-when-cross-origin"
          />
          <p className="t-caption card-pay__note">
            Payments by Pesapal, regulated by the Central Bank of Kenya. If you close this page before paying, nothing is charged.{" "}
            <a className="text-link" href={pay.checkoutUrl} target="_top" rel="noopener">Form not loading? Open it on Pesapal</a>
          </p>
        </section>
        <aside className="card card-pay__summary" aria-label="Your order">
          <p className="eyebrow">Order {order.number}</p>
          <ul className="card-pay__items">
            {order.items.map((i) => (
              <li key={i.id}>
                <span>{i.quantity > 1 ? `${i.quantity} × ` : ""}{i.name}</span>
                <span className="price">{formatKes(i.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="summary-rows">
            <div className="summary-total">
              <dt>To pay</dt>
              <dd className="price">{formatKes(pay.amount)}</dd>
            </div>
          </dl>
          <a className="btn btn-outline btn-block" href={`/checkout/status/${order.number}`}>Pay another way</a>
        </aside>
      </div>
    </div>
  );
}
