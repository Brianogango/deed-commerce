"use client";

import { useActionState, useState } from "react";

import { reserveAction, type ReserveState } from "@/app/[lang]/reserve/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    how: "How do you want it?",
    xpress: "Deed Xpress collection",
    shop: "Collect at the shop",
    free: " · free",
    delivery: (a: string) => `Delivery · KES ${a}`,
    rider: "Who should the rider ask for?",
    theirPhone: "Their phone",
    town: "Town or estate",
    street: "Street or building",
    landmark: "Landmark (optional)",
    noPayment: "No payment now. We check with our partner within 4 working hours and send you a payment request by SMS.",
    reserving: "Reserving…",
    reserve: "Reserve without paying",
  },
  sw: {
    how: "Ungependa kuipataje?",
    xpress: "Kuchukua Deed Xpress",
    shop: "Chukua dukani",
    free: " · bure",
    delivery: (a: string) => `Kuletewa · KES ${a}`,
    rider: "Mpelekaji amuulizie nani?",
    theirPhone: "Simu yake",
    town: "Mji au mtaa",
    street: "Barabara au jengo",
    landmark: "Alama ya karibu (si lazima)",
    noPayment: "Hakuna malipo sasa. Tunathibitisha na mshirika wetu ndani ya saa 4 za kazi na kukutumia ombi la malipo kwa SMS.",
    reserving: "Inaweka…",
    reserve: "Weka bila kulipa",
  },
});

interface Props {
  productId: string;
  quantity: number;
  defaultName: string;
  defaultPhone: string;
  deliveryFee: number;
  locations: { id: string; name: string; kind: "shop" | "xpress" }[];
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** Reserve (A2.8): no payment now; Deed checks with the partner and sends a payment request. */
export function ReserveForm({ productId, quantity, defaultName, defaultPhone, deliveryFee, locations }: Props) {
  const t = T[useLang()];
  const [state, action, pending] = useActionState<ReserveState, FormData>(reserveAction, { errors: {} });
  const [choice, setChoice] = useState<string>(locations[0]?.id ?? "delivery");
  const delivery = choice === "delivery";
  const e = state.errors;
  const err = (k: keyof typeof e) => (e[k] ? <span className="error">{e[k]}</span> : null);
  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="quantity" value={quantity} />
      <input type="hidden" name="fulfilment" value={delivery ? "delivery" : "collect"} />
      <input type="hidden" name="locationId" value={delivery ? "" : choice} />
      {e.form ? (
        <p className="notice notice-error" role="alert">
          {e.form}
        </p>
      ) : null}
      <fieldset className="option-cards">
        <legend className="t-h3" style={{ marginBottom: 10 }}>
          {t.how}
        </legend>
        {locations.map((l) => (
          <label key={l.id} className="option-card">
            <input type="radio" name="where" checked={choice === l.id} onChange={() => setChoice(l.id)} />
            <span className="option-text">
              <strong>
                {l.kind === "xpress" ? t.xpress : t.shop}
                {t.free}
              </strong>
              <span className="t-muted">{l.name}</span>
            </span>
          </label>
        ))}
        <label className="option-card">
          <input type="radio" name="where" checked={delivery} onChange={() => setChoice("delivery")} />
          <span className="option-text">
            <strong>{t.delivery(KES.format(deliveryFee))}</strong>
            <span className="t-muted">Nairobi</span>
          </span>
        </label>
      </fieldset>
      {err("locationId")}
      {delivery ? (
        <div className="form-grid">
          <div className="field">
            <label htmlFor="recipient">{t.rider}</label>
            <input id="recipient" name="recipient" defaultValue={defaultName} />
            {err("recipient")}
          </div>
          <div className="field">
            <label htmlFor="addressPhone">{t.theirPhone}</label>
            <input id="addressPhone" name="addressPhone" type="tel" defaultValue={defaultPhone} />
            {err("phone")}
          </div>
          <input type="hidden" name="county" value="Nairobi" />
          <div className="field">
            <label htmlFor="town">{t.town}</label>
            <input id="town" name="town" />
            {err("town")}
          </div>
          <div className="field">
            <label htmlFor="street">{t.street}</label>
            <input id="street" name="street" />
            {err("street")}
          </div>
          <div className="field full">
            <label htmlFor="landmark">{t.landmark}</label>
            <input id="landmark" name="landmark" />
          </div>
        </div>
      ) : null}
      <p className="t-body2">
        {t.noPayment}
      </p>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending} aria-busy={pending}>
        {pending ? t.reserving : t.reserve}
      </button>
    </form>
  );
}
