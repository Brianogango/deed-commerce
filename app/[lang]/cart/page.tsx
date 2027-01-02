import { expressLabel, expressMinutes } from "@/lib/express";
import { cartVat, linesVat } from "@/lib/business/vat";
import { mpesaPromptsOn } from "@/lib/erp/commerce";
import type { Metadata } from "next";
import { CartCountSync } from "@/components/header/islands";
import { TidyCheckoutForm } from "@/components/cart/TidyCheckoutForm";
import { SubmitButton } from "@/components/SubmitButton";
import Link from "@/components/StoreLink";

import { RecentlyViewed } from "@/components/compare/RecentlyViewed";

import { Icon } from "@/components/Icon";
import { PromoCode } from "@/components/cart/PromoCode";
import { getSession } from "@/lib/auth/session";
import { appliedPromo, priceWithPromo } from "@/lib/promo";
import { ProductImage } from "@/components/ProductImage";
import { activeCampaign, availability, discountPct } from "@/lib/catalog";
import { loadCart } from "@/lib/cart";
import { formatKes } from "@/lib/format";
import { getDeliveryRates, getLocations } from "@/lib/erp/client";
import { collectionAt, collectionContext } from "@/lib/collection";
import { collectLine, earliest } from "@/lib/hours";
import { cheapestRate } from "@/lib/erp/delivery-rates";
import { DELIVERY_FEE } from "@/lib/orders";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

import { clearCartAction, removeItemAction, updateQuantityAction } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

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
  const { lang, t: d } = await pageLang(params);
  const t = d.cart;
  const cart = await loadCart();
  // Delivery by area (ERP rates): only "from" is known here; the area is picked at checkout.
  const fromFee = cheapestRate(await getDeliveryRates().catch(() => []));
  // "Collect today / tomorrow / Monday" from the shops' opening hours, holidays, cut-off and where the stock is.
  const locations = await getLocations().catch(() => []);
  const hasPoints = locations.some((l) => l.kind === "xpress");
  const shops = locations.filter((l) => l.kind === "shop");
  const ctx = collectionContext();
  const collectWhen = (l: (typeof cart.lines)[number]) => {
    const when = collectLine(earliest(shops.map((s) => collectionAt(s, [l], l.upgrades.length ? 1 : 0, ctx))), lang);
    return l.upgrades.length ? `${when} · ${t.afterUpgrade}` : when;
  };
  const live = cart.lines.filter((l) => l.available);
  // A promo code applied here: the ERP says what it takes off now (checked again when the stock is held).
  const promoCode = live.length ? await appliedPromo() : null;
  const session = await getSession();
  const promo = promoCode ? await priceWithPromo(promoCode, live, session?.customer.phone ?? null, session?.customerId ?? "guest").catch(() => null) : null;
  const promoOk = promo?.valid ? promo : null;
  const itemsTotal = promoOk ? promoOk.total : cart.total;
  const deliveryFee = fromFee === undefined ? formatKes(DELIVERY_FEE) : t.fromFee.replace("{fee}", formatKes(fromFee));
  const vatEstimate = promoOk ? linesVat(promoOk.lines) : cartVat(live);
  const deliveryTotal = fromFee === undefined ? formatKes(itemsTotal + DELIVERY_FEE) : t.plusDelivery.replace("{total}", formatKes(itemsTotal));
  const gone = cart.lines.filter((l) => !l.available);

  if (!cart.lines.length) {
    return (
      <div className="container">
        <CartCountSync count={0} />
        <div className="state">
          <div className="state-mark">
            <Icon name="cart-shopping" />
          </div>
          <h1 className="t-h2">{t.emptyTitle}</h1>
          <p>{t.emptyText}</p>
          <Link href="/renewed" className="btn btn-outline btn-block">
            {t.shopRenewed}
          </Link>
          <Link href="/search" className="btn btn-secondary btn-block">{lang === "sw" ? "Tafuta bidhaa" : "Search all products"}</Link>
          <RecentlyViewed availableOnly />
        </div>
      </div>
    );
  }

  return (
    <div className="container cart-page">
      <CartCountSync count={cart.itemCount} />
      <div className="cart-main">
        <h1 className="t-display cart-title">{t.title}</h1>
        <Link href="/" className="text-link">{lang === "sw" ? "Endelea kununua" : "Continue shopping"}</Link>
        <p className="t-body2">
          {t.items(cart.itemCount)} · {t.heldNote}
        </p>

        {cart.removed ? <p className="notice notice-warning">{t.removed(cart.removed)}</p> : null}

        <ul className="cart-lines">
          {[...live, ...gone].map((l) => {
            const campaign = activeCampaign(l.product);
            const stock = availability(l.product, lang);
            const minutes = l.readyIn?.max === 0 ? expressMinutes(l.product.vendorOption) : null;
            const express = minutes ? (stock.supplierReady ? stock.short : expressLabel(lang, minutes).short) : null;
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
                    {l.available ? <span className="badge badge-soft">{express ? express : l.readyIn ? oneDay(t.readyInDays.replace("{d}", l.readyIn.min === l.readyIn.max ? `${l.readyIn.max}` : `${l.readyIn.min}–${l.readyIn.max}`)) : collectWhen(l)}</span> : <span className="badge badge-soft">{t.gone}</span>}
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
                    <SubmitButton className="cart-trash" aria-label={`${t.remove} ${l.product.name}`} title={t.remove}>
                      <Icon name="trash" />
                    </SubmitButton>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
        <form action={clearCartAction} className="cart-clear">
          <SubmitButton className="link-btn">{t.clearCart}</SubmitButton>
        </form>
      </div>

      {/* Pickup or delivery: chosen here, carried to checkout in the address (works without JavaScript). How to pay is chosen at checkout. */}
      <TidyCheckoutForm formId="cart-go" />
      <form id="cart-go" action={lang === "sw" ? "/sw/checkout" : "/checkout"} method="get" className="card cart-summary" aria-label={t.summary}>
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
                  <span className="segment-delta">{deliveryFee}</span>
                </label>
              </div>
              <p className="t-small t-muted">
                <span className="if-pickup">{hasPoints ? t.pickupHint : lang === "sw" ? "Dukani" : "At the Deed shop"}</span>
                <span className="if-delivery">{fromFee === undefined ? t.deliveryHint : t.deliveryHintArea}</span>
              </p>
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
          {promoOk ? (
            <div>
              <dt>
                {t.promoLabel} · {promoOk.code}
              </dt>
              <dd className="t-success">− {formatKes(promoOk.discount)}</dd>
            </div>
          ) : null}
          <div className="if-pickup">
            <dt>{t.pickup}</dt>
            <dd>{t.free}</dd>
          </div>
          <div className="if-delivery">
            <dt>{t.delivery}</dt>
            <dd>{deliveryFee}</dd>
          </div>
          <div>
            <dt>{lang === "sw" ? "Bidhaa pamoja na VAT" : "Items incl. VAT"}</dt>
            <dd>{formatKes(itemsTotal + vatEstimate)}</dd>
          </div>
          <div className="summary-total">
            <dt>{t.total} ({t.excludesVat})</dt>
            <dd className="price">
              <span className="if-pickup">{formatKes(itemsTotal)}</span>
              <span className="if-delivery">{deliveryTotal}</span>
            </dd>
          </div>
        </dl>
        {!session && <p className="checkout-note t-small">
          {mpesaPromptsOn()
            ? (lang === "sw" ? "Lipa kwa M-Pesa bila kuingia." : "Check out as a guest with M-Pesa.")
            : (lang === "sw" ? "Ingia kabla ya kulipa. Tutahifadhi kikapu chako." : "Sign in before payment. Your cart will be saved.")}
        </p>}
        {live.length ? (
          <PromoCode
            applied={promoOk ? { code: promoOk.code, amountText: formatKes(promoOk.discount) } : null}
            refused={promoCode && promo && !promo.valid ? { code: promoCode, message: promo.message } : null}
            t={{ label: t.promoLabel, placeholder: t.promoPlaceholder, apply: t.promoApply, applying: t.promoApplying, remove: t.promoRemove, applied: t.promoApplied, checked: t.promoChecked }}
          />
        ) : null}
        {live.length ? (
          <button type="submit" className="btn btn-primary btn-lg btn-block">
            {t.checkout}
          </button>
        ) : (
          <button type="button" className="btn btn-lg btn-block" disabled>
            {t.nothing}
          </button>
        )}
        <p className="t-small t-muted" style={{ textAlign: "center" }}>
          {live.length && hasPoints ? `${t.chooseLater} ` : null}
          {t.footnote}
        </p>
      </form>

      {live.length ? (
        <div className="buy-bar" role="region" aria-label={t.checkout}>
          <div className="buy-bar-price">
            <span className="price">
              <span className="if-pickup">{formatKes(itemsTotal)}</span>
              <span className="if-delivery">{deliveryTotal}</span>
            </span>
            <span>
              {t.items(cart.itemCount)} · {t.excludesVat}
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
