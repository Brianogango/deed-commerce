import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { Icon } from "@/components/Icon";
import { ProductImage } from "@/components/ProductImage";
import { defaultAddress } from "@/lib/account-data";
import { getSession } from "@/lib/auth/session";
import { maskEmail } from "@/lib/email";
import { maskPhone } from "@/lib/auth/tokens";
import { loadCart } from "@/lib/cart";
import { googleAvailable } from "@/lib/auth/google";
import { getDeliveryRates, getLocations, isMockMode } from "@/lib/erp/client";
import { cheapestRate } from "@/lib/erp/delivery-rates";
import { cardSwitchedOn } from "@/lib/erp/commerce";
import { financingFor, financingSwitchedOn } from "@/lib/erp/financing";
import { cartVat } from "@/lib/business/vat";
import { formatKes, fullName } from "@/lib/format";
import { DELIVERY_FEE } from "@/lib/orders";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { nationalPhone } from "@/lib/phone";

export async function generateMetadata({ params }: PageProps<"/[lang]/checkout">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.checkout.metaTitle, ...pageMeta(lang, "/checkout"), robots: { index: false } };
}

/** Checkout (A2.4, A2.5). Signed in, or a guest paying by M-Pesa (lib/guest-checkout.ts); every step that touches money waits for the ERP. */
export default async function CheckoutPage({ params, searchParams }: PageProps<"/[lang]/checkout">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.checkout;
  // Pickup or delivery and the payment method chosen on the cart (?get=, ?pay=) survive the sign-in.
  const sp = await searchParams;
  const get = sp.get === "delivery" ? "delivery" : "collect";
  const pay = sp.pay === "card" ? "card" : sp.pay === "financing" ? "paylater" : "mpesa";
  const choices = new URLSearchParams();
  if (typeof sp.get === "string") choices.set("get", sp.get);
  if (typeof sp.pay === "string") choices.set("pay", sp.pay);
  if (typeof sp.point === "string") choices.set("point", sp.point);
  const here = `/checkout${choices.size ? `?${choices}` : ""}`;
  // Signed in, or a guest paying by M-Pesa (lib/guest-checkout.ts).
  const session = await getSession();
  // (A chosen Deed Xpress point arrives as ?point= and is offered first.)
  const cart = await loadCart();
  const lines = cart.lines.filter((l) => l.available);
  if (!lines.length) redirect("/cart");
  const locations = (await getLocations().catch(() => [])).map((l) => ({
    id: l.id,
    name: l.name,
    address: l.address,
    kind: l.kind,
    town: l.town,
    hours: l.hours.map((h) => `${h.days} ${h.hours}`).join(" · "),
  }));
  const point = sp.point;
  if (typeof point === "string") {
    const i = locations.findIndex((l) => l.id === point);
    if (i > 0) locations.unshift(...locations.splice(i, 1));
  }
  // Pay later only where a licensed partner accepts this basket (A2.4, A3.8).
  // Financing shows "Coming soon" until a partner is signed up.
  const offer = await financingFor({ lines: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })), total: cart.total });
  const c = session?.customer;
  // Delivery by area (ERP rates): the fee is known once the customer picks their area in the form.
  const rates = await getDeliveryRates().catch(() => []);
  const fromFee = cheapestRate(rates);
  const deliveryTotal = (items: number) => (fromFee === undefined ? formatKes(items + DELIVERY_FEE) : t.plusDelivery.replace("{total}", formatKes(items)));
  // Prices are without VAT; ticking "Add VAT" in the form adds 16% on the items (CSS shows the matching total).
  const vat = cartVat(lines);
  // Saved addresses only past the recycled-number check (§9); never for a guest.
  const saved = session?.fullAccess && c ? await defaultAddress(c.id) : null;

  return (
    <div className="container checkout-page">
      <div>
        <h1 className="t-display checkout-title">{t.title}</h1>
        {/* Phones: what you're paying for, at the top (the full summary sits below the form). */}
        <details className="card order-peek">
          <summary>
            <span>
              <strong>{t.yourOrder}</strong> · {d.cart.items(cart.itemCount)}
            </span>
            <Total items={cart.total} vat={vat} delivery={deliveryTotal} />
          </summary>
          <ul className="checkout-items">
            {lines.map((l) => (
              <li key={l.itemId}>
                <span className="mini-well">
                  <ProductImage product={l.product} sizes="56px" />
                </span>
                <span>
                  <strong>{l.product.unit ? `${l.product.name.split(" — ")[0]} · ${d.cart.grade} ${l.product.unit.passport.grade}` : l.product.name}</strong>
                  <span className="t-small t-muted">
                    {l.quantity > 1 ? `${t.qty} ${l.quantity} · ` : ""}
                    {formatKes(l.lineTotal)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </details>
        <CheckoutForm
          phoneMasked={c?.phone ? maskPhone(c.phone) : c?.email ? maskEmail(c.email) : ""}
          defaultMpesaPhone={c?.phone ? nationalPhone(c.phone) : ""}
          needsPhone={Boolean(c && !c.phone)}
          googleOn={googleAvailable()}
          testSite={!isMockMode() && process.env.SITE_ENV !== "production"}
          defaultName={session?.fullAccess && c ? fullName(c) : ""}
          guestSignInHref={session ? undefined : `/sign-in?next=${encodeURIComponent(here)}`}
          savedAddress={saved ?? undefined}
          email={session?.fullAccess ? (c?.email ?? undefined) : undefined}
          subtotal={cart.total}
          vat={vat}
          deliveryFee={DELIVERY_FEE}
          deliveryRates={rates}
          readyLabel={cart.readyLabel}
          readyIn={cart.readyIn}
          locations={locations}
          icons={{ check: <Icon name="check" />, shield: <Icon name="shield-halved" />, alert: <Icon name="exclamation" />, shop: <Icon name="store" />, point: <Icon name="location-dot" />, truck: <Icon name="truck-fast" /> }}
          t={t}
          payLater={offer ? { partnerId: offer.partnerId, partnerName: offer.partnerName } : undefined}
          financingNote={offer ? undefined : financingSwitchedOn() ? t.financingNotHere : t.financingSoon}
          initialFulfilment={get}
          initialPointId={typeof point === "string" ? point : undefined}
          cardOn={cardSwitchedOn()}
          initialMethod={!session || (pay === "paylater" && !offer) || (pay === "card" && !cardSwitchedOn()) ? "mpesa" : pay}
          lppHref={lines.length === 1 && lines[0]!.quantity === 1 && lines[0]!.product.departmentSlug === "laptops" ? `/lipa-pole-pole?product=${encodeURIComponent(lines[0]!.product.id)}` : undefined}
        />
      </div>
      <aside className="card checkout-summary" aria-label={t.yourOrder}>
        <ul className="checkout-items">
          {lines.map((l) => (
            <li key={l.itemId}>
              <span className="mini-well">
                <ProductImage product={l.product} sizes="56px" />
              </span>
              <span>
                <strong>{l.product.unit ? `${l.product.name.split(" — ")[0]} · ${d.cart.grade} ${l.product.unit.passport.grade}` : l.product.name}</strong>
                <span className="t-small t-muted">
                  {l.product.unit ? `${l.product.name.split(" — ")[1]} · S/N ${l.product.unit.passport.serialMasked}` : `${t.qty} ${l.quantity}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <dl className="summary-rows">
          {lines.map((l) => (
            <div key={l.itemId}>
              <dt>{l.product.unit ? t.laptop : l.product.name.split(" ")[0] + (l.quantity > 1 ? ` × ${l.quantity}` : "")}</dt>
              <dd>{formatKes(l.lineTotal - (l.upgrades.reduce((n, u) => n + u.priceDelta, 0) + (l.care?.priceDelta ?? 0)) * l.quantity)}</dd>
            </div>
          ))}
          {lines.flatMap((l) =>
            l.upgrades.map((u) => (
              <div key={`${l.itemId}-${u.label}`}>
                <dt>
                  {u.label} {u.group.toLowerCase()} {t.upgrade}
                </dt>
                <dd>{u.priceDelta >= 0 ? `+ ${formatKes(u.priceDelta)}` : `− ${formatKes(-u.priceDelta)}`}</dd>
              </div>
            )),
          )}
          {lines.flatMap((l) =>
            l.care && l.care.priceDelta ? (
              <div key={`${l.itemId}-care`}>
                <dt>
                  Deed Care+ {l.care.label} · {l.care.months} {lang === "sw" ? "miezi" : "months"}
                </dt>
                <dd>+ {formatKes(l.care.priceDelta)}</dd>
              </div>
            ) : [],
          )}
          {cart.savings.map((s) => (
            <div key={s.campaignName}>
              <dt>
                {s.campaignName} {t.saving}
              </dt>
              <dd className="t-success">{t.included}</dd>
            </div>
          ))}
          <div>
            <dt>{t.vat}</dt>
            <dd>
              <span className="if-novat">{t.vatNotAdded}</span>
              <span className="if-vat">+ {formatKes(vat)}</span>
            </dd>
          </div>
          <div className="if-delivery">
            <dt>{t.delivery}</dt>
            <dd>{fromFee === undefined ? formatKes(DELIVERY_FEE) : t.byArea.replace("{fee}", formatKes(fromFee))}</dd>
          </div>
          <div className="summary-total">
            <dt>{t.toPay}</dt>
            <dd className="price">
              <Total items={cart.total} vat={vat} delivery={deliveryTotal} />
            </dd>
          </div>
        </dl>
        <p className="t-small t-muted if-collect">{fromFee === undefined ? t.deliveryAdds.replace("{fee}", formatKes(DELIVERY_FEE)) : t.deliveryAddsArea.replace("{fee}", formatKes(fromFee))}</p>
        <div className="chips">
          {lines.some((l) => l.product.mode === "deed_renewed") ? <span className="chip chip-sm">{t.chipWarranty}</span> : null}
          <span className="chip chip-sm">{t.chipReturns}</span>
          <span className="chip chip-sm">{t.chipEtims}</span>
        </div>
      </aside>
    </div>
  );
}

/** The total for collection or delivery, with or without VAT; CSS shows the one that matches the choices in the form (no client code). */
function Total({ items, vat, delivery }: { items: number; vat: number; delivery: (items: number) => string }) {
  return (
    <>
      <span className="if-collect if-novat">{formatKes(items)}</span>
      <span className="if-collect if-vat">{formatKes(items + vat)}</span>
      <span className="if-delivery if-novat">{delivery(items)}</span>
      <span className="if-delivery if-vat">{delivery(items + vat)}</span>
    </>
  );
}
