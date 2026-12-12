"use client";

import { type FormEvent, type ReactNode, startTransition, useActionState, useEffect, useRef, useState } from "react";

import { type CheckoutState, placeOrderAction } from "@/app/[lang]/checkout/actions";
import { nationalPhone } from "@/lib/phone";

interface LocationOption {
  id: string;
  name: string;
  address: string;
  hours: string;
  kind: "shop" | "xpress";
}

interface Props {
  phoneMasked: string;
  defaultMpesaPhone: string;
  defaultName: string;
  /** The customer's default saved address (A3.11), to start the delivery form with. */
  savedAddress?: { recipient: string; phone: string; town: string; street: string; landmark: string | null };
  email?: string;
  subtotal: number;
  deliveryFee: number;
  readyLabel: string;
  /** Something is ordered in: working days until it is all ready ("2–3"). */
  readyIn?: string | null;
  locations: LocationOption[];
  icons: { check: ReactNode; shield: ReactNode; alert: ReactNode };
  /** Lipa Pole Pole is offered when the cart is a single laptop it can save for. */
  lppHref?: string;
  /** Pay later (A3.8): offered only when a licensed partner accepts this basket. */
  payLater?: { partnerId: string; partnerName: string };
  /** Without a partner for this basket: why Financing can't be picked ("Coming soon"). */
  financingNote?: string;
  /** False until a card provider is set up: Card shows "Coming soon". */
  cardOn?: boolean;
  /** Chosen on the cart. */
  initialFulfilment?: "collect" | "delivery";
  initialMethod?: "mpesa" | "card" | "paylater";
  t: Record<keyof (typeof import("@/lib/i18n/en"))["en"]["checkout"], string>;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const kes = (n: number) => `KES ${KES.format(n)}`;

/**
 * One-page checkout (A2.4, A2.5): phone, how you get it, receipt, pay.
 * "Pay" creates the ERP order and the stock hold, then requests the M-Pesa
 * prompt through the ERP, or opens the card provider's hosted page. Payment
 * methods are shown by eligibility: Lipa Pole Pole only for a single laptop.
 */
export function CheckoutForm({ phoneMasked, defaultMpesaPhone, defaultName, savedAddress, email, subtotal, deliveryFee, readyLabel, readyIn, locations, icons, lppHref, payLater, financingNote, cardOn = true, initialFulfilment = "collect", initialMethod = "mpesa", t }: Props) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrderAction, { errors: {} });
  const [fulfilment, setFulfilment] = useState<"collect" | "delivery">(initialFulfilment);
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [receipt, setReceipt] = useState<"personal" | "business">("personal");
  const [method, setMethod] = useState<"mpesa" | "card" | "paylater">(initialMethod);
  const partner = (s: string) => s.replaceAll("{partner}", payLater?.partnerName ?? "");
  const e = state.errors;
  const fee = fulfilment === "delivery" ? deliveryFee : 0;
  const total = state.newTotal ?? subtotal + fee;
  const loc = locations.find((l) => l.id === locationId);
  const formRef = useRef<HTMLFormElement>(null);

  // Submitting through onSubmit, not the form action alone, so React does not
  // reset the form: after an error the address, email and KRA PIN stay typed.
  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const data = new FormData(ev.currentTarget);
    startTransition(() => action(data));
  };

  // After an error, bring the first problem into view (the Pay button is often
  // in the bar at the bottom of a phone, far from the field) and focus it.
  useEffect(() => {
    if (!Object.keys(state.errors).length) return;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], .notice-error, .error');
    if (!first) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    if (!first.matches("input, select, textarea")) first.tabIndex = -1;
    first.focus({ preventScroll: true });
  }, [state]);

  const err = (k: keyof typeof e) =>
    e[k] ? (
      <span className="error" id={`err-${k}`}>
        {e[k]}
      </span>
    ) : null;
  const inv = (k: keyof typeof e) => (e[k] ? { "aria-invalid": true as const, "aria-describedby": `err-${k}` } : {});

  return (
    <form ref={formRef} action={action} onSubmit={submit} className="checkout-steps" noValidate>
      <input type="hidden" name="expectedTotal" value={total} />

      {e.form ? (
        <div className="notice notice-error" role="alert">
          {icons.alert}
          <span>{e.form}</span>
        </div>
      ) : null}

      <section className="step is-done" aria-labelledby="step-phone">
        <span className="step-num">{icons.check}</span>
        <h2 id="step-phone">{t.yourPhone}</h2>
        <span className="step-summary">{phoneMasked} · {t.verified}</span>
      </section>

      <section className="step" aria-labelledby="step-get">
        <span className="step-num">2</span>
        <h2 id="step-get">{t.howGet}</h2>
        <div className="step-body">
          <div className="option-cards" role="radiogroup" aria-label={t.collectOrDeliver}>
            {locations.map((l) => (
              <label key={l.id} className="option-card">
                <input
                  type="radio"
                  name="choice"
                  value={l.id}
                  checked={fulfilment === "collect" && locationId === l.id}
                  onChange={() => {
                    setFulfilment("collect");
                    setLocationId(l.id);
                  }}
                />
                <span className="option-text">
                  <strong>{l.kind === "xpress" ? t.xpressCollect : t.shopCollect} · {t.free}</strong>
                  <span className="t-muted">
                    {l.name} · {readyIn ? t.readyInDays.replace("{d}", readyIn) : readyLabel === "Collect today" ? t.readyToday : t.readyTomorrow}
                  </span>
                </span>
              </label>
            ))}
            <label className="option-card">
              <input type="radio" name="choice" value="delivery" checked={fulfilment === "delivery"} onChange={() => setFulfilment("delivery")} />
              <span className="option-text">
                <strong>{t.delivery} · {kes(deliveryFee)}</strong>
                <span className="t-muted">{readyIn ? `Nairobi · ${t.readyInDays.replace("{d}", readyIn)}` : t.deliveryWhen}</span>
              </span>
            </label>
          </div>
          <input type="hidden" name="fulfilment" value={fulfilment} />
          <input type="hidden" name="locationId" value={fulfilment === "collect" ? locationId : ""} />
          {err("locationId")}
          {fulfilment === "collect" && loc ? (
            <p className="t-small t-muted">
              {loc.address} · {loc.hours}
            </p>
          ) : null}
          {fulfilment === "delivery" ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="recipient">{t.rider}</label>
                <input id="recipient" name="recipient" defaultValue={savedAddress?.recipient ?? defaultName} autoComplete="name" {...inv("recipient")} />
                {err("recipient")}
              </div>
              <div className="field">
                <label htmlFor="addressPhone">{t.theirPhone}</label>
                <input id="addressPhone" name="addressPhone" type="tel" inputMode="tel" defaultValue={savedAddress ? nationalPhone(savedAddress.phone) : defaultMpesaPhone} autoComplete="tel" {...inv("phone")} />
                {err("phone")}
              </div>
              <div className="field">
                <label htmlFor="county">{t.county}</label>
                <select id="county" name="county" defaultValue="Nairobi" {...inv("county")}>
                  <option>Nairobi</option>
                </select>
                {err("county")}
              </div>
              <div className="field">
                <label htmlFor="town">{t.town}</label>
                <input id="town" name="town" defaultValue={savedAddress?.town} placeholder={t.townHint} {...inv("town")} />
                {err("town")}
              </div>
              <div className="field full">
                <label htmlFor="street">{t.street}</label>
                <input id="street" name="street" defaultValue={savedAddress?.street} autoComplete="street-address" {...inv("street")} />
                {err("street")}
              </div>
              <div className="field full">
                <label htmlFor="landmark">{t.landmark}</label>
                <input id="landmark" name="landmark" defaultValue={savedAddress?.landmark ?? undefined} placeholder={t.landmarkHint} />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="step" aria-labelledby="step-receipt">
        <span className="step-num">3</span>
        <h2 id="step-receipt">{t.receipt}</h2>
        <div className="step-body">
          <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }} role="radiogroup" aria-label={t.receiptType}>
            <label className="segment">
              <input type="radio" name="receipt" value="personal" checked={receipt === "personal"} onChange={() => setReceipt("personal")} />
              <span className="segment-label">{t.personal}</span>
              <span className="segment-delta">{t.personalHint}</span>
            </label>
            <label className="segment">
              <input type="radio" name="receipt" value="business" checked={receipt === "business"} onChange={() => setReceipt("business")} />
              <span className="segment-label">{t.business}</span>
              <span className="segment-delta">{t.businessHint}</span>
            </label>
          </div>
          {receipt === "business" ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="companyName">{t.company}</label>
                <input id="companyName" name="companyName" autoComplete="organization" {...inv("companyName")} />
                {err("companyName")}
              </div>
              <div className="field">
                <label htmlFor="kraPin">{t.kraPin}</label>
                <input id="kraPin" name="kraPin" placeholder="P051234567X" autoCapitalize="characters" {...inv("kraPin")} />
                {err("kraPin")}
              </div>
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="email">{t.email}</label>
            <input id="email" name="email" type="email" defaultValue={email} autoComplete="email" {...inv("email")} />
            {err("email")}
          </div>
        </div>
      </section>

      <section className="step is-active" aria-labelledby="step-pay">
        <span className="step-num">4</span>
        <h2 id="step-pay">{t.pay}</h2>
        <span className="step-summary">{method === "card" ? t.card : method === "paylater" ? t.payLater : t.mpesa}</span>
        <div className="step-body">
          <div className="segments pay-methods" role="radiogroup" aria-label={t.payHow}>
            <label className="segment">
              <input type="radio" name="method" value="mpesa" checked={method === "mpesa"} onChange={() => setMethod("mpesa")} />
              <span className="segment-label">{t.mpesa}</span>
              <span className="segment-delta">{t.mpesaHint}</span>
            </label>
            {lppHref ? (
              <a className="segment" href={lppHref}>
                <span className="segment-label">{t.lpp}</span>
                <span className="segment-delta">{t.lppHint}</span>
              </a>
            ) : null}
            <label className={`segment${cardOn ? "" : " is-soon"}`}>
              <input type="radio" name="method" value="card" checked={method === "card"} onChange={() => setMethod("card")} disabled={!cardOn} />
              <span className="segment-label">{t.card}</span>
              <span className="segment-delta">{cardOn ? t.cardHint : t.financingSoon}</span>
            </label>
            {payLater ? (
              <label className="segment">
                <input type="radio" name="method" value="paylater" checked={method === "paylater"} onChange={() => setMethod("paylater")} />
                <span className="segment-label">{t.payLater}</span>
                <span className="segment-delta">{partner(t.payLaterHint)}</span>
              </label>
            ) : financingNote ? (
              <label className="segment is-soon">
                <input type="radio" name="method" value="paylater" disabled />
                <span className="segment-label">{t.payLater}</span>
                <span className="segment-delta">{financingNote}</span>
              </label>
            ) : null}
          </div>
          {method === "paylater" && payLater ? <input type="hidden" name="partnerId" value={payLater.partnerId} /> : null}
          {method === "mpesa" ? (
            <div className="field">
              <label htmlFor="mpesaPhone">{t.mpesaNumber}</label>
              <input id="mpesaPhone" name="mpesaPhone" type="tel" inputMode="tel" defaultValue={defaultMpesaPhone} autoComplete="tel" {...inv("mpesaPhone")} />
              {err("mpesaPhone")}
            </div>
          ) : null}
          <button type="submit" className="btn btn-primary btn-lg btn-block pay-btn" disabled={pending} aria-busy={pending}>
            {pending ? t.holding : method === "card" ? t.payCard.replace("{amount}", kes(total)) : method === "paylater" ? partner(t.payLaterBtn) : t.payAmount.replace("{amount}", kes(total))}
          </button>
          <p className="notice notice-info">
            {icons.shield}
            <span>
              {method === "card" ? t.cardNote : method === "paylater" ? partner(t.payLaterNote) : t.mpesaNote}
            </span>
          </p>
        </div>
      </section>

      <div className="buy-bar" role="region" aria-label={t.pay}>
        <div className="buy-bar-price">
          <span className="t-small t-muted">{t.total}</span>
          <span className="price">{kes(total)}</span>
        </div>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? t.holdingShort : method === "card" ? t.payByCard : method === "paylater" ? partner(t.payLaterBtn) : t.payAmount.replace("{amount}", kes(total))}
        </button>
      </div>
    </form>
  );
}
