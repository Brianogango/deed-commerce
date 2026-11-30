"use client";

import { type ReactNode, useActionState, useState } from "react";

import { type CheckoutState, placeOrderAction } from "@/app/checkout/actions";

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
  email?: string;
  subtotal: number;
  deliveryFee: number;
  readyLabel: string;
  locations: LocationOption[];
  icons: { check: ReactNode; shield: ReactNode; alert: ReactNode };
  /** Lipa Pole Pole is offered when the cart is a single laptop it can save for. */
  lppHref?: string;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const kes = (n: number) => `KES ${KES.format(n)}`;

/**
 * One-page checkout (A2.4, A2.5): phone, how you get it, receipt, pay.
 * "Pay" creates the ERP order and the stock hold, then requests the M-Pesa
 * prompt through the ERP, or opens the card provider's hosted page. Payment
 * methods are shown by eligibility: Lipa Pole Pole only for a single laptop.
 */
export function CheckoutForm({ phoneMasked, defaultMpesaPhone, defaultName, email, subtotal, deliveryFee, readyLabel, locations, icons, lppHref }: Props) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrderAction, { errors: {} });
  const [fulfilment, setFulfilment] = useState<"collect" | "delivery">("collect");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [receipt, setReceipt] = useState<"personal" | "business">("personal");
  const [method, setMethod] = useState<"mpesa" | "card">("mpesa");
  const e = state.errors;
  const fee = fulfilment === "delivery" ? deliveryFee : 0;
  const total = state.newTotal ?? subtotal + fee;
  const loc = locations.find((l) => l.id === locationId);

  const err = (k: keyof typeof e) =>
    e[k] ? (
      <span className="error" id={`err-${k}`}>
        {e[k]}
      </span>
    ) : null;
  const inv = (k: keyof typeof e) => (e[k] ? { "aria-invalid": true as const, "aria-describedby": `err-${k}` } : {});

  return (
    <form action={action} className="checkout-steps" noValidate>
      <input type="hidden" name="expectedTotal" value={total} />

      {e.form ? (
        <div className="notice notice-error" role="alert">
          {icons.alert}
          <span>{e.form}</span>
        </div>
      ) : null}

      <section className="step is-done" aria-labelledby="step-phone">
        <span className="step-num">{icons.check}</span>
        <h2 id="step-phone">Your phone</h2>
        <span className="step-summary">{phoneMasked} · verified</span>
      </section>

      <section className="step" aria-labelledby="step-get">
        <span className="step-num">2</span>
        <h2 id="step-get">How you get it</h2>
        <div className="step-body">
          <div className="option-cards" role="radiogroup" aria-label="Collection or delivery">
            {locations.map((l) => (
              <label key={l.id} className="option-card">
                <input
                  type="radio"
                  name="choice"
                  checked={fulfilment === "collect" && locationId === l.id}
                  onChange={() => {
                    setFulfilment("collect");
                    setLocationId(l.id);
                  }}
                />
                <span className="option-text">
                  <strong>{l.kind === "xpress" ? "Deed Xpress collection" : "Collect at the shop"} · free</strong>
                  <span className="t-muted">
                    {l.name} · {readyLabel === "Collect today" ? "ready today" : "ready tomorrow"}
                  </span>
                </span>
              </label>
            ))}
            <label className="option-card">
              <input type="radio" name="choice" checked={fulfilment === "delivery"} onChange={() => setFulfilment("delivery")} />
              <span className="option-text">
                <strong>Delivery · {kes(deliveryFee)}</strong>
                <span className="t-muted">Nairobi · next working day</span>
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
                <label htmlFor="recipient">Who should the rider ask for?</label>
                <input id="recipient" name="recipient" defaultValue={defaultName} autoComplete="name" {...inv("recipient")} />
                {err("recipient")}
              </div>
              <div className="field">
                <label htmlFor="addressPhone">Their phone</label>
                <input id="addressPhone" name="addressPhone" type="tel" inputMode="tel" defaultValue={defaultMpesaPhone} autoComplete="tel" {...inv("phone")} />
                {err("phone")}
              </div>
              <div className="field">
                <label htmlFor="county">County</label>
                <select id="county" name="county" defaultValue="Nairobi" {...inv("county")}>
                  <option>Nairobi</option>
                </select>
                {err("county")}
              </div>
              <div className="field">
                <label htmlFor="town">Town or estate</label>
                <input id="town" name="town" placeholder="e.g. Westlands" {...inv("town")} />
                {err("town")}
              </div>
              <div className="field full">
                <label htmlFor="street">Street or building</label>
                <input id="street" name="street" autoComplete="street-address" {...inv("street")} />
                {err("street")}
              </div>
              <div className="field full">
                <label htmlFor="landmark">Landmark (optional)</label>
                <input id="landmark" name="landmark" placeholder="e.g. Opposite the petrol station" />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="step" aria-labelledby="step-receipt">
        <span className="step-num">3</span>
        <h2 id="step-receipt">Receipt</h2>
        <div className="step-body">
          <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }} role="radiogroup" aria-label="Receipt type">
            <label className="segment">
              <input type="radio" name="receipt" value="personal" checked={receipt === "personal"} onChange={() => setReceipt("personal")} />
              <span className="segment-label">Personal</span>
              <span className="segment-delta">eTIMS receipt by SMS</span>
            </label>
            <label className="segment">
              <input type="radio" name="receipt" value="business" checked={receipt === "business"} onChange={() => setReceipt("business")} />
              <span className="segment-label">Business</span>
              <span className="segment-delta">Invoice with your KRA PIN</span>
            </label>
          </div>
          {receipt === "business" ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="companyName">Company name</label>
                <input id="companyName" name="companyName" autoComplete="organization" {...inv("companyName")} />
                {err("companyName")}
              </div>
              <div className="field">
                <label htmlFor="kraPin">Company KRA PIN</label>
                <input id="kraPin" name="kraPin" placeholder="P051234567X" autoCapitalize="characters" {...inv("kraPin")} />
                {err("kraPin")}
              </div>
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="email">Email for the receipt (optional)</label>
            <input id="email" name="email" type="email" defaultValue={email} autoComplete="email" {...inv("email")} />
            {err("email")}
          </div>
        </div>
      </section>

      <section className="step is-active" aria-labelledby="step-pay">
        <span className="step-num">4</span>
        <h2 id="step-pay">Pay</h2>
        <span className="step-summary">{method === "card" ? "Card" : "M-Pesa"}</span>
        <div className="step-body">
          <div className="segments pay-methods" role="radiogroup" aria-label="How you'll pay">
            <label className="segment">
              <input type="radio" name="method" value="mpesa" checked={method === "mpesa"} onChange={() => setMethod("mpesa")} />
              <span className="segment-label">M-Pesa</span>
              <span className="segment-delta">prompt on phone</span>
            </label>
            {lppHref ? (
              <a className="segment" href={lppHref}>
                <span className="segment-label">Lipa Pole Pole</span>
                <span className="segment-delta">save in parts, collect when paid</span>
              </a>
            ) : null}
            <label className="segment">
              <input type="radio" name="method" value="card" checked={method === "card"} onChange={() => setMethod("card")} />
              <span className="segment-label">Card</span>
              <span className="segment-delta">Visa · Mastercard</span>
            </label>
          </div>
          {method === "mpesa" ? (
            <div className="field">
              <label htmlFor="mpesaPhone">M-Pesa number</label>
              <input id="mpesaPhone" name="mpesaPhone" type="tel" inputMode="tel" defaultValue={defaultMpesaPhone} autoComplete="tel" {...inv("mpesaPhone")} />
              {err("mpesaPhone")}
            </div>
          ) : null}
          <button type="submit" className="btn btn-primary btn-lg btn-block pay-btn" disabled={pending} aria-busy={pending}>
            {pending ? "Holding your items…" : method === "card" ? `Pay ${kes(total)} by card` : `Pay ${kes(total)}`}
          </button>
          <p className="notice notice-info">
            {icons.shield}
            <span>
              {method === "card"
                ? "You'll enter your card on our payment provider's secure page; Deed never sees your card number. Nothing is charged if you cancel there."
                : "If the payment fails or you cancel, the hold ends and nothing is charged. We confirm every payment with Safaricom before marking it paid."}
            </span>
          </p>
        </div>
      </section>

      <div className="buy-bar" role="region" aria-label="Pay">
        <div className="buy-bar-price">
          <span className="t-small t-muted">Total</span>
          <span className="price">{kes(total)}</span>
        </div>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Holding…" : method === "card" ? `Pay by card` : `Pay ${kes(total)}`}
        </button>
      </div>
    </form>
  );
}
