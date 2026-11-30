import type { Metadata } from "next";
import Link from "next/link";

import { RecentlyViewed } from "@/components/compare/RecentlyViewed";

import { Icon } from "@/components/Icon";
import { ProductImage } from "@/components/ProductImage";
import { activeCampaign, discountPct } from "@/lib/catalog";
import { loadCart } from "@/lib/cart";
import { formatKes } from "@/lib/format";

import { removeItemAction, updateQuantityAction } from "./actions";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };

/**
 * Cart (A2.2, A2.3). The cart shows today's catalogue price; the ERP
 * calculates the authoritative total again at checkout, when the hold is made.
 * Stock is not held in the cart.
 */
export default async function CartPage() {
  const cart = await loadCart();
  const live = cart.lines.filter((l) => l.available);
  const gone = cart.lines.filter((l) => !l.available);

  if (!cart.lines.length) {
    return (
      <div className="container">
        <div className="state">
          <div className="state-mark">
            <Icon name="cart-shopping" />
          </div>
          <h1 className="t-h2">Your cart is empty</h1>
          <p>Every renewed laptop shows its own test results. Find one you like.</p>
          <Link href="/c/laptops?category=renewed-laptops" className="btn btn-secondary btn-block">
            Shop renewed laptops
          </Link>
          <RecentlyViewed />
        </div>
      </div>
    );
  }

  return (
    <div className="container cart-page">
      <div className="cart-main">
        <h1 className="t-display cart-title">Your cart</h1>
        <p className="t-body2">
          {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"} · held for you only once you pay
        </p>

        {cart.removed ? <p className="notice notice-warning">{cart.removed === 1 ? "An item is" : `${cart.removed} items are`} no longer on the store and was removed.</p> : null}

        <ul className="cart-lines">
          {[...live, ...gone].map((l) => {
            const campaign = activeCampaign(l.product);
            const pp = l.product.unit?.passport;
            const title = pp ? `${l.product.name.split(" — ")[0]} · Grade ${pp.grade}` : l.product.name;
            const specs = pp ? [l.product.name.split(" — ")[1], `battery ${pp.batteryHealthPct}%`].filter(Boolean).join(" · ") : l.product.keySpecs.join(" · ");
            return (
              <li key={l.itemId} className={`card cart-line${l.available ? "" : " is-gone"}`}>
                <Link href={l.href} className="cart-thumb" tabIndex={-1} aria-hidden="true">
                  <ProductImage product={l.product} sizes="96px" />
                  {campaign ? <span className="badge badge-deal mini">−{discountPct(campaign)}%</span> : null}
                </Link>
                <div className="cart-info">
                  <Link href={l.href} className="cart-name">
                    {title}
                  </Link>
                  <span className="t-small t-muted">{specs}</span>
                  {l.upgrades.length ? <span className="t-small">Upgrades: {l.upgrades.map((u) => `${u.group} ${u.label}`).join(", ")}</span> : null}
                  <span className="cart-tags">
                    {l.available ? <span className="badge badge-soft">{l.upgrades.length ? "Ready tomorrow · after the upgrade" : "Collect today"}</span> : <span className="badge badge-soft">No longer available</span>}
                    {l.product.warranty.months ? <span className="badge badge-soft">{l.product.warranty.months}-month warranty</span> : null}
                    {l.campaignName ? <span className="badge badge-soft">{l.campaignName}</span> : null}
                  </span>
                  {l.available && l.priceSeen !== l.unitPrice ? (
                    <span className="t-small" style={{ color: "var(--warning)" }}>
                      Price updated from {formatKes(l.priceSeen)}
                    </span>
                  ) : null}
                  {l.maxQuantity > 1 && l.available ? (
                    <div className="stepper stepper-sm" aria-label={`Quantity of ${title}`}>
                      <form action={updateQuantityAction}>
                        <input type="hidden" name="itemId" value={l.itemId} />
                        <input type="hidden" name="quantity" value={l.quantity - 1} />
                        <button type="submit" aria-label="One fewer">
                          −
                        </button>
                      </form>
                      <span className="stepper-value" aria-live="polite">
                        {l.quantity}
                      </span>
                      <form action={updateQuantityAction}>
                        <input type="hidden" name="itemId" value={l.itemId} />
                        <input type="hidden" name="quantity" value={l.quantity + 1} />
                        <button type="submit" aria-label="One more" disabled={l.quantity >= l.maxQuantity}>
                          +
                        </button>
                      </form>
                    </div>
                  ) : null}
                </div>
                <div className="cart-price">
                  {l.referencePrice ? <span className="price-was">{formatKes(l.referencePrice * l.quantity)}</span> : null}
                  <span className="price">{formatKes(l.lineTotal)}</span>
                  <form action={removeItemAction}>
                    <input type="hidden" name="itemId" value={l.itemId} />
                    <button type="submit" className="link-btn">
                      Remove
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="card cart-summary" aria-label="Order summary">
        {cart.savings.map((s) => (
          <p key={s.campaignName} className="saved-pill">
            <Icon name="check" /> <span className="t-cyan">{s.campaignName}</span> saved you {formatKes(s.amount)}
          </p>
        ))}
        <h2 className="t-h3">Order summary</h2>
        <dl className="summary-rows">
          <div>
            <dt>Items ({cart.itemCount})</dt>
            <dd>{formatKes(cart.subtotalBeforeDeals)}</dd>
          </div>
          {cart.savings.map((s) => (
            <div key={s.campaignName}>
              <dt>{s.campaignName}</dt>
              <dd className="t-success">− {formatKes(s.amount)}</dd>
            </div>
          ))}
          <div>
            <dt>Collection</dt>
            <dd>Free</dd>
          </div>
          <div className="summary-total">
            <dt>Total</dt>
            <dd className="price">{formatKes(cart.total)}</dd>
          </div>
        </dl>
        {live.length ? (
          <Link href="/checkout" className="btn btn-primary btn-lg btn-block">
            Checkout · pay with M-Pesa
          </Link>
        ) : (
          <button type="button" className="btn btn-lg btn-block" disabled>
            Nothing to check out
          </button>
        )}
        <p className="t-small t-muted" style={{ textAlign: "center" }}>
          VAT included · eTIMS receipt · 7-day returns
        </p>
      </aside>

      {live.length ? (
        <div className="buy-bar" role="region" aria-label="Checkout">
          <div className="buy-bar-price">
            <span className="price">{formatKes(cart.total)}</span>
            <span>
              {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"} · VAT included
            </span>
          </div>
          <Link href="/checkout" className="btn btn-primary">
            Checkout
          </Link>
        </div>
      ) : null}
    </div>
  );
}
