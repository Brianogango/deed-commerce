import type { Metadata } from "next";
import { SubmitButton } from "@/components/SubmitButton";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { type BasketLine, CheckoutBasket } from "@/components/checkout/CheckoutBasket";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { fill } from "@/components/checkout/fill";
import { ForgotSomething, type Suggestion } from "@/components/checkout/ForgotSomething";
import { Kes } from "@/components/checkout/Kes";
import { ChosenDeliveryFee, ChosenDeliveryTotal } from "@/components/checkout/ChosenDelivery";
import { Icon } from "@/components/Icon";
import { removePromoAction } from "@/app/[lang]/cart/actions";
import { appliedPromo, priceWithPromo } from "@/lib/promo";
import { linesVat } from "@/lib/business/vat";
import { ProductImage } from "@/components/ProductImage";
import { defaultAddress } from "@/lib/account-data";
import { getSession } from "@/lib/auth/session";
import { getBizSession } from "@/lib/business/session";
import { maskEmail } from "@/lib/email";
import { maskPhone } from "@/lib/auth/tokens";
import { loadCart } from "@/lib/cart";
import { googleAvailable } from "@/lib/auth/google";
import { getDeliveryRates, getLocations, getProducts, isMockMode } from "@/lib/erp/client";
import { currentPrice, productHref } from "@/lib/catalog";
import { setupFor } from "@/lib/recommend";
import { cheapestRate } from "@/lib/erp/delivery-rates";
import { cardSwitchedOn, mpesaPromptsOn } from "@/lib/erp/commerce";
import { financingFor, financingSwitchedOn } from "@/lib/erp/financing";
import { cartVat } from "@/lib/business/vat";
import { formatKes, fullName } from "@/lib/format";
import { DELIVERY_FEE } from "@/lib/orders";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { nationalPhone } from "@/lib/phone";
import { collectionAt, collectionContext } from "@/lib/collection";
import { openLine, pointLine } from "@/lib/hours";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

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
  // The cart's form can bring fields that are not choices (the promo box's own hidden fields, when the
  // page's script had not loaded): the address is tidied rather than left reading ?code=&$ACTION_….
  if (Object.keys(sp).some((k) => k === "code" || k.startsWith("$ACTION"))) redirect(here);
  // Signed in, or a guest paying by M-Pesa (lib/guest-checkout.ts).
  const [session, biz] = await Promise.all([getSession(), getBizSession().catch(() => null)]);
  const org = biz?.user.organisation.name;
  // Signed in to Deed Business only: a company purchase belongs in the portal (approvals, contract
  // prices, credit, company invoices), so the store's checkout doesn't take it as a guest order.
  if (biz && !session) {
    return (
      <div className="container">
        <div className="auth-card">
          <p className="eyebrow">{t.bizOnlyEyebrow}</p>
          <h1 className="t-h2">{t.bizOnlyHeading}</h1>
          <p className="t-small t-muted">{t.bizOnlyText.replaceAll("{org}", org ?? "")}</p>
          <a href="/b" className="btn btn-primary">
            {t.bizOnlyPortal}
          </a>
          <a href={`/sign-in?next=${encodeURIComponent(here)}`} className="text-link t-small">
            {t.bizOnlyPersonal} ›
          </a>
        </div>
      </div>
    );
  }
  // A guest is known by the phone an M-Pesa prompt is answered on. Without prompts everyone signs in first.
  if (!session && !mpesaPromptsOn()) redirect(`/sign-in?next=${encodeURIComponent(here)}`);
  // (A chosen Deed Xpress point arrives as ?point= and is offered first.)
  const cart = await loadCart();
  const lines = cart.lines.filter((l) => l.available);
  if (!lines.length) redirect("/cart");
  // Every point stays listed on a closed day, with when the order is ready there ("Closed today · Ready Monday from 09:00").
  // Shops: from their opening hours, holidays, the cut-off and where the stock is; an upgrade adds a day.
  // Xpress points: when they're open (they get the order from Deed, so no same-day promise).
  const ctx = collectionContext();
  const extraDays = cart.lines.some((l) => l.available && l.upgrades.length) ? 1 : 0;
  const locations = (await getLocations().catch(() => [])).map((l) => ({
    id: l.id,
    name: l.name,
    address: l.address,
    kind: l.kind,
    town: l.town,
    hours: l.hours.map((h) => `${h.days} ${h.hours}`).join(" · "),
    status: l.kind === "shop" ? pointLine(l.hours, collectionAt(l, lines, extraDays, ctx), lang, ctx.now, ctx.holidays) : openLine(l.hours, lang, ctx.now, ctx.holidays),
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
  // By area: "KES … + delivery" until the customer picks their area, then the full total (ChosenDelivery).
  const deliveryTotal = (items: number) =>
    fromFee === undefined ? <Kes value={items + DELIVERY_FEE} /> : <ChosenDeliveryTotal items={items} fallback={fill(t.plusDelivery, "total", <Kes value={items} />)} />;
  // Prices are without VAT; ticking "Add VAT" in the form adds 16% on the items (CSS shows the matching total).
  const vatBefore = cartVat(lines);
  // A promo code applied in the cart: the ERP prices it on these lines; VAT is then on the reduced lines, as the hold will be.
  const promoCode = await appliedPromo();
  const promo = promoCode ? await priceWithPromo(promoCode, lines, c?.phone ?? null, c?.id ?? "guest").catch(() => null) : null;
  const promoOk = promo?.valid ? promo : null;
  const items = promoOk ? promoOk.total : cart.total;
  const vat = promoOk ? linesVat(promoOk.lines) : vatBefore;
  // Saved addresses only past the recycled-number check (§9); never for a guest.
  const saved = session?.fullAccess && c ? await defaultAddress(c.id) : null;

  // The order, editable in place (quantities, remove), and "Forgot something?".
  const basket: BasketLine[] = lines.map((l) => ({
    itemId: l.itemId,
    name: l.product.unit ? `${l.product.name.split(" — ")[0]} · ${d.cart.grade} ${l.product.unit.passport.grade}` : l.product.name,
    detail: l.product.unit ? `${l.product.name.split(" — ")[1] ?? ""} · S/N ${l.product.unit.passport.serialMasked}` : undefined,
    extras: [
      ...l.upgrades.map((u) => `${u.label} ${u.group.toLowerCase()} ${t.upgrade}`),
      ...(l.care && l.care.priceDelta ? [`Deed Care+ ${l.care.label} · ${l.care.months} ${lang === "sw" ? "miezi" : "months"}`] : []),
    ],
    href: l.href,
    image: <ProductImage product={l.product} sizes="56px" />,
    quantity: l.quantity,
    maxQuantity: l.maxQuantity,
    unit: Boolean(l.product.unit),
    lineTotal: l.lineTotal,
  }));
  const inOrder = lines.map((l) => l.product.id);
  const catalogue = await getProducts().catch(() => []);
  const suggestions: Suggestion[] = [];
  for (const l of lines)
    for (const s of setupFor(l.product, catalogue))
      if (suggestions.length < 3 && !inOrder.includes(s.product.id) && !suggestions.some((x) => x.id === s.product.id))
        suggestions.push({ id: s.product.id, name: s.product.name, price: currentPrice(s.product), href: productHref(s.product), image: <ProductImage product={s.product} sizes="56px" /> });
  const basketT = { basket: t.basket, more: t.more, fewer: t.fewer, remove: t.remove, thisUnit: t.thisUnit, maxed: t.maxed, updating: t.updating, qty: t.qty };
  const basketIcons = { plus: <Icon name="plus" />, minus: <Icon name="minus" />, trash: <Icon name="trash" /> };
  const forgot = (id: string) => (
    <ForgotSomething
      id={id}
      suggestions={suggestions}
      inOrder={inOrder}
      icons={{ plus: <Icon name="plus" />, check: <Icon name="check" />, search: <Icon name="magnifying-glass" /> }}
      t={{ forgot: t.forgot, forgotSub: t.forgotSub, goesWith: t.goesWith, searchAdd: t.searchAdd, searchLabel: t.searchLabel, noMatch: t.noMatch, add: t.add, adding: t.adding, added: t.added, addName: t.addName, choose: t.choose }}
    />
  );

  return (
    <div className="container checkout-page">
      <div>
        <h1 className="t-display checkout-title">{t.title}</h1>
        {biz && org ? (
          <p className="notice t-small" role="note">
            {t.bizPersonalNote.replaceAll("{org}", org)}{" "}
            <a href="/b" className="text-link">
              Deed Business ›
            </a>
          </p>
        ) : null}
        {/* Phones: what you're paying for, at the top (the full summary sits below the form). */}
        <details className="card order-peek">
          <summary>
            <span>
              <strong>{t.yourOrder}</strong> · {d.cart.items(cart.itemCount)}
            </span>
            <Total items={items} vat={vat} delivery={deliveryTotal} />
            <span className="peek-edit t-small">{t.editOrder}</span>
          </summary>
          <CheckoutBasket lines={basket} icons={basketIcons} t={basketT} />
          {forgot("peek")}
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
          subtotal={items}
          vat={vat}
          deliveryFee={DELIVERY_FEE}
          deliveryRates={rates}
          readyIn={cart.readyIn}
          locations={locations}
          icons={{ check: <Icon name="check" />, shield: <Icon name="shield-halved" />, alert: <Icon name="exclamation" />, shop: <Icon name="store" />, point: <Icon name="location-dot" />, truck: <Icon name="truck-fast" /> }}
          t={t}
          payLater={offer ? { partnerId: offer.partnerId, partnerName: offer.partnerName } : undefined}
          financingNote={offer || !financingSwitchedOn() ? undefined : t.financingNotHere}
          initialFulfilment={get}
          initialPointId={typeof point === "string" ? point : undefined}
          cardOn={cardSwitchedOn()}
          mpesaOn={mpesaPromptsOn()}
          initialMethod={!mpesaPromptsOn() ? (pay === "paylater" && offer ? pay : "card") : !session || (pay === "paylater" && !offer) || (pay === "card" && !cardSwitchedOn()) ? "mpesa" : pay}
          lppHref={lines.length === 1 && lines[0]!.quantity === 1 && lines[0]!.product.departmentSlug === "laptops" ? `/lipa-pole-pole?product=${encodeURIComponent(lines[0]!.product.id)}` : undefined}
        />
      </div>
      <aside className="card checkout-summary" aria-label={t.yourOrder}>
        <h2 className="t-h4 basket-title">{t.yourOrder}</h2>
        <CheckoutBasket lines={basket} icons={basketIcons} t={basketT} />
        <dl className="summary-rows">
          <div>
            <dt>{t.itemsRow.replace("{n}", String(cart.itemCount))}</dt>
            <dd>
              <Kes value={cart.total} />
            </dd>
          </div>
          {cart.savings.map((s) => (
            <div key={s.campaignName}>
              <dt>
                {t.youSave} · {s.campaignName}
              </dt>
              <dd className="t-success">
                <Kes value={s.amount} />
              </dd>
            </div>
          ))}
          {promoOk ? (
            <div>
              <dt>
                {t.promoRow} · {promoOk.code}
              </dt>
              <dd className="t-success">
                − <Kes value={promoOk.discount} />
              </dd>
            </div>
          ) : promoCode && promo && !promo.valid ? (
            <div>
              <dt>
                {t.promoRow} · {promoCode}
              </dt>
              <dd className="t-small">
                {promo.message}{" "}
                <form action={removePromoAction} style={{ display: "inline" }}>
                  <SubmitButton className="link-btn">
                    {t.promoRemove}
                  </SubmitButton>
                </form>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>{t.vat}</dt>
            <dd>
              <span className="if-novat">{t.vatNotAdded}</span>
              <span className="if-vat">
                + <Kes value={vat} />
              </span>
            </dd>
          </div>
          <div className="if-delivery">
            <dt>{t.delivery}</dt>
            <dd>{fromFee === undefined ? formatKes(DELIVERY_FEE) : <ChosenDeliveryFee fallback={t.byArea.replace("{fee}", formatKes(fromFee))} />}</dd>
          </div>
          <div className="summary-total">
            <dt>{t.toPay}</dt>
            <dd className="price">
              <Total items={items} vat={vat} delivery={deliveryTotal} />
            </dd>
          </div>
        </dl>
        <p className="t-small t-muted if-collect">{fromFee === undefined ? t.deliveryAdds.replace("{fee}", formatKes(DELIVERY_FEE)) : t.deliveryAddsArea.replace("{fee}", formatKes(fromFee))}</p>
        <div className="chips">
          {lines.some((l) => l.product.mode === "deed_renewed") ? <span className="chip chip-sm">{t.chipWarranty}</span> : null}
          <span className="chip chip-sm">{t.chipReturns}</span>
          <span className="chip chip-sm">{t.chipEtims}</span>
        </div>
        <div className="aside-forgot">{forgot("aside")}</div>
      </aside>
    </div>
  );
}

/** The total for collection or delivery, with or without VAT; CSS shows the one that matches the choices in the form. Amounts count to their new value when the order changes. */
function Total({ items, vat, delivery }: { items: number; vat: number; delivery: (items: number) => ReactNode }) {
  return (
    <>
      <span className="if-collect if-novat">
        <Kes value={items} />
      </span>
      <span className="if-collect if-vat">
        <Kes value={items + vat} />
      </span>
      <span className="if-delivery if-novat">{delivery(items)}</span>
      <span className="if-delivery if-vat">{delivery(items + vat)}</span>
    </>
  );
}
