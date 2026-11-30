import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { Icon } from "@/components/Icon";
import { ProductImage } from "@/components/ProductImage";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { loadCart } from "@/lib/cart";
import { getLocations } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { DELIVERY_FEE } from "@/lib/orders";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

/** Checkout (A2.4, A2.5). Requires a verified phone; every step that touches money waits for the ERP. */
export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const session = await requireSession("/checkout");
  // (A chosen Deed Xpress point arrives as ?point= and is offered first.)
  const cart = await loadCart();
  const lines = cart.lines.filter((l) => l.available);
  if (!lines.length) redirect("/cart");
  const locations = (await getLocations().catch(() => [])).map((l) => ({
    id: l.id,
    name: l.name,
    address: l.address,
    kind: l.kind,
    hours: l.hours.map((h) => `${h.days} ${h.hours}`).join(" · "),
  }));
  const point = (await searchParams).point;
  if (typeof point === "string") {
    const i = locations.findIndex((l) => l.id === point);
    if (i > 0) locations.unshift(...locations.splice(i, 1));
  }
  const c = session.customer;
  const nationalPhone = `0${c.phone.replace(/^\+254/, "")}`;

  return (
    <div className="container checkout-page">
      <div>
        <h1 className="t-display checkout-title">Almost yours.</h1>
        <CheckoutForm
          phoneMasked={maskPhone(c.phone)}
          defaultMpesaPhone={nationalPhone}
          defaultName={session.fullAccess ? [c.firstName, c.lastName].filter(Boolean).join(" ") : ""}
          email={session.fullAccess ? (c.email ?? undefined) : undefined}
          subtotal={cart.total}
          deliveryFee={DELIVERY_FEE}
          readyLabel={cart.readyLabel}
          locations={locations}
          icons={{ check: <Icon name="check" />, shield: <Icon name="shield-halved" />, alert: <Icon name="exclamation" /> }}
          lppHref={lines.length === 1 && lines[0]!.quantity === 1 && lines[0]!.product.departmentSlug === "laptops" ? `/lipa-pole-pole?product=${encodeURIComponent(lines[0]!.product.id)}` : undefined}
        />
      </div>
      <aside className="card checkout-summary" aria-label="Your order">
        <ul className="checkout-items">
          {lines.map((l) => (
            <li key={l.itemId}>
              <span className="mini-well">
                <ProductImage product={l.product} sizes="56px" />
              </span>
              <span>
                <strong>{l.product.unit ? `${l.product.name.split(" — ")[0]} · Grade ${l.product.unit.passport.grade}` : l.product.name}</strong>
                <span className="t-small t-muted">
                  {l.product.unit ? `${l.product.name.split(" — ")[1]} · S/N ${l.product.unit.passport.serialMasked}` : `Qty ${l.quantity}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <dl className="summary-rows">
          {lines.map((l) => (
            <div key={l.itemId}>
              <dt>{l.product.unit ? "Laptop" : l.product.name.split(" ")[0] + (l.quantity > 1 ? ` × ${l.quantity}` : "")}</dt>
              <dd>{formatKes(l.lineTotal - l.upgrades.reduce((n, u) => n + u.priceDelta, 0) * l.quantity)}</dd>
            </div>
          ))}
          {lines.flatMap((l) =>
            l.upgrades.map((u) => (
              <div key={`${l.itemId}-${u.label}`}>
                <dt>
                  {u.label} {u.group.toLowerCase()} upgrade
                </dt>
                <dd>{u.priceDelta >= 0 ? `+ ${formatKes(u.priceDelta)}` : `− ${formatKes(-u.priceDelta)}`}</dd>
              </div>
            )),
          )}
          {cart.savings.map((s) => (
            <div key={s.campaignName}>
              <dt>{s.campaignName} saving</dt>
              <dd className="t-success">included</dd>
            </div>
          ))}
          <div>
            <dt>VAT</dt>
            <dd>included</dd>
          </div>
          <div className="summary-total">
            <dt>To pay</dt>
            <dd className="price">{formatKes(cart.total)}</dd>
          </div>
        </dl>
        <p className="t-small t-muted">Delivery, if you choose it, adds {formatKes(DELIVERY_FEE)}. The final total is confirmed when your items are held.</p>
        <div className="chips">
          {lines.some((l) => l.product.mode === "deed_renewed") ? <span className="chip chip-sm">6-month warranty</span> : null}
          <span className="chip chip-sm">7-day returns</span>
          <span className="chip chip-sm">eTIMS receipt</span>
        </div>
      </aside>
    </div>
  );
}
