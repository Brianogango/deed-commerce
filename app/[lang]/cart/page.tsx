import type { Metadata } from "next";
import Link from "next/link";

import { RecentlyViewed } from "@/components/compare/RecentlyViewed";

import { Icon } from "@/components/Icon";
import { ProductImage } from "@/components/ProductImage";
import { activeCampaign, discountPct } from "@/lib/catalog";
import { loadCart } from "@/lib/cart";
import { cardSwitchedOn } from "@/lib/erp/commerce";
import { financingFor, financingSwitchedOn } from "@/lib/erp/financing";
import { formatKes } from "@/lib/format";
import { DELIVERY_FEE } from "@/lib/orders";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

import { removeItemAction, updateQuantityAction } from "./actions";

/** "Ready in 1 working days" → "Ready in 1 working day". */
const oneDay = (s: string) => s.replace(/\b1 working days\b/, "1 working day");

export async function generateMetadata({ params }: PageProps<"/[lang]/cart">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.cart.title, ...pageMeta(lang, "/cart"), robots: { index: false } };
}

/**
 * Cart (A2.2, A2.3). The cart shows today's catalogue price; the ERP
 * calculates the authoritative total again at checkout, when the hold is made.
 * Stock is not held in the cart.
 */
export default async function CartPage({ params }: PageProps<"/[lang]/cart">) {
  const { t: d } = await pageLang(params);
  const t = d.cart;
  const cart = await loadCart();
  const live = cart.lines.filter((l) => l.available);
  const gone = cart.lines.filter((l) => !l.available);
  // Financing: "Coming soon" until a partner is signed up, then only for baskets the partner accepts (A3.8).
  const financing = live.length ? await financingFor({ lines: live.map((l) => ({ productId: l.product.id, quantity: l.quantity })), total: cart.total }) : undefined;
  const cardOn = cardSwitchedOn();
  const financingHint = financing ? t.financingWith.replace("{partner}", financing.partnerName) : financingSwitchedOn() ? t.financingNotHere : t.financingSoon;

  if (!cart.lines.length) {
    return (
      <div className="container">
        <div className="state">
          <div className="state-mark">
            <Icon name="cart-shopping" />
          </div>
          <h1 className="t-h2">{t.emptyTitle}</h1>
          <p>{t.emptyText}</p>
          <Link href="/c/laptops?category=renewed-laptops" className="btn btn-secondary btn-block">
            {t.shopRenewed}
          </Link>
          <RecentlyViewed />
        </div>
      </div>
    );
  }

  return (
    <div className="container cart-page">
      <div className="cart-main">
        <h1 className="t-display cart-title">{t.title}</h1>
        <p className="t-body2">
          {t.items(cart.itemCount)} · {t.heldNote}
        </p>

        {cart.removed ? <p className="notice notice-warning">{t.removed(cart.removed)}</p> : null}

        <ul className="cart-lines">
          {[...live, ...gone].map((l) => {
            const campaign = activeCampaign(l.product);
            const pp = l.product.unit?.passport;
            const title = pp ? `${l.product.name.split(" — ")[0]} · ${t.grade} ${pp.grade}` : l.product.name;
            const specs = pp ? [l.product.name.split(" — ")[1], t.battery(pp.batteryHealthPct)].filter(Boolean).join(" · ") : l.product.keySpecs.join(" · ");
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
                  {l.upgrades.length ? <span className="t-small">{t.upgrades} {l.upgrades.map((u) => `${u.group} ${u.label}`).join(", ")}</span> : null}
                  {l.care && l.care.priceDelta ? <span className="t-small">Deed Care+ {l.care.label}</span> : null}
                  <span className="cart-tags">
                    {l.available ? <span className="badge badge-soft">{l.readyIn ? oneDay(t.readyInDays.replace("{d}", l.readyIn.min === l.readyIn.max ? `${l.readyIn.max}` : `${l.readyIn.min}–${l.readyIn.max}`)) : l.upgrades.length ? t.readyTomorrow : t.collectToday}</span> : <span className="badge badge-soft">{t.gone}</span>}
                    {(l.care?.months ?? l.product.warranty.months) ? <span className="badge badge-soft">{t.warranty(l.care?.months ?? l.product.warranty.months)}</span> : null}
                    {l.campaignName ? <span className="badge badge-soft">{l.campaignName}</span> : null}
                  </span>
                  {l.available && l.priceSeen !== l.unitPrice ? (
                    <span className="t-small" style={{ color: "var(--warning)" }}>
                      {t.priceUpdated(formatKes(l.priceSeen))}
                    </span>
                  ) : null}
                  {l.maxQuantity > 1 && l.available ? (
                    <div className="stepper stepper-sm" aria-label={t.quantityOf(title)}>
                      <form action={updateQuantityAction}>
                        <input type="hidden" name="itemId" value={l.itemId} />
                        <input type="hidden" name="quantity" value={l.quantity - 1} />
                        {/* Stops at 1: taking the last one out is what Remove is for. */}
                        <button type="submit" aria-label={t.fewer} disabled={l.quantity <= 1}>
                          −
                        </button>
                      </form>
                      <span className="stepper-value" aria-live="polite">
                        {l.quantity}
                      </span>
                      <form action={updateQuantityAction}>
                        <input type="hidden" name="itemId" value={l.itemId} />
                        <input type="hidden" name="quantity" value={l.quantity + 1} />
                        <button type="submit" aria-label={t.more} disabled={l.quantity >= l.maxQuantity}>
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
                      {t.remove}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Pickup or delivery, and how to pay: chosen here, carried to checkout in the address (works without JavaScript). */}
      <form id="cart-go" action="/checkout" method="get" className="card cart-summary" aria-label={t.summary}>
        {cart.savings.map((s) => (
          <p key={s.campaignName} className="saved-pill">
            <Icon name="check" /> <span className="t-cyan">{s.campaignName}</span> {t.savedYou} {formatKes(s.amount)}
          </p>
        ))}
        <h2 className="t-h3">{t.summary}</h2>

        {live.length ? (
          <>
            <fieldset className="cart-choice">
              <legend className="cart-choice-title">{t.getIt}</legend>
              <div className="segments cart-segments">
                <label className="segment">
                  <input type="radio" name="get" value="pickup" defaultChecked />
                  <span className="segment-label">
                    <Icon name="store" /> {t.pickup}
                  </span>
                  <span className="segment-delta">{t.free}</span>
                </label>
                <label className="segment">
                  <input type="radio" name="get" value="delivery" />
                  <span className="segment-label">
                    <Icon name="truck-fast" /> {t.delivery}
                  </span>
                  <span className="segment-delta">{formatKes(DELIVERY_FEE)}</span>
                </label>
              </div>
              <p className="t-small t-muted">
                <span className="if-pickup">{t.pickupHint}</span>
                <span className="if-delivery">{t.deliveryHint}</span>
              </p>
            </fieldset>

            <fieldset className="cart-choice">
              <legend className="cart-choice-title">{t.payWith}</legend>
              <div className="segments cart-pay">
                <label className="segment">
                  <input type="radio" name="pay" value="mpesa" defaultChecked />
                  <span className="segment-label">{t.mpesa}</span>
                  <span className="segment-delta">{t.mpesaHint}</span>
                </label>
                <label className={`segment${cardOn ? "" : " is-soon"}`}>
                  <input type="radio" name="pay" value="card" disabled={!cardOn} />
                  <span className="segment-label">{t.card}</span>
                  <span className="segment-delta">{cardOn ? t.cardHint : t.financingSoon}</span>
                </label>
                <label className={`segment${financing ? "" : " is-soon"}`}>
                  <input type="radio" name="pay" value="financing" disabled={!financing} />
                  <span className="segment-label">{t.financing}</span>
                  <span className="segment-delta">{financingHint}</span>
                </label>
              </div>
            </fieldset>
          </>
        ) : null}

        <dl className="summary-rows">
          <div>
            <dt>{t.itemsN(cart.itemCount)}</dt>
            <dd>{formatKes(cart.subtotalBeforeDeals)}</dd>
          </div>
          {cart.savings.map((s) => (
            <div key={s.campaignName}>
              <dt>{s.campaignName}</dt>
              <dd className="t-success">− {formatKes(s.amount)}</dd>
            </div>
          ))}
          <div className="if-pickup">
            <dt>{t.pickup}</dt>
            <dd>{t.free}</dd>
          </div>
          <div className="if-delivery">
            <dt>{t.delivery}</dt>
            <dd>{formatKes(DELIVERY_FEE)}</dd>
          </div>
          <div className="summary-total">
            <dt>{t.total}</dt>
            <dd className="price">
              <span className="if-pickup">{formatKes(cart.total)}</span>
              <span className="if-delivery">{formatKes(cart.total + DELIVERY_FEE)}</span>
            </dd>
          </div>
        </dl>
        {live.length ? (
          <button type="submit" className="btn btn-primary btn-lg btn-block">
            <span className="if-mpesa">{t.checkoutMpesa}</span>
            <span className="if-card">{t.checkoutCard}</span>
            <span className="if-financing">{t.checkoutFinancing}</span>
          </button>
        ) : (
          <button type="button" className="btn btn-lg btn-block" disabled>
            {t.nothing}
          </button>
        )}
        <p className="t-small t-muted" style={{ textAlign: "center" }}>
          {live.length ? `${t.chooseLater} ` : null}
          {t.footnote}
        </p>
      </form>

      {live.length ? (
        <div className="buy-bar" role="region" aria-label={t.checkout}>
          <div className="buy-bar-price">
            <span className="price">
              <span className="if-pickup">{formatKes(cart.total)}</span>
              <span className="if-delivery">{formatKes(cart.total + DELIVERY_FEE)}</span>
            </span>
            <span>
              {t.items(cart.itemCount)} · {t.vatIncluded}
            </span>
          </div>
          <button type="submit" form="cart-go" className="btn btn-primary">
            {t.checkout}
          </button>
        </div>
      ) : null}
    </div>
  );
}
