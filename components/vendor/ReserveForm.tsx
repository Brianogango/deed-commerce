"use client";

import { useActionState, useState } from "react";

import { reserveAction, type ReserveState } from "@/app/[lang]/reserve/actions";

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
          How do you want it?
        </legend>
        {locations.map((l) => (
          <label key={l.id} className="option-card">
            <input type="radio" name="where" checked={choice === l.id} onChange={() => setChoice(l.id)} />
            <span className="option-text">
              <strong>{l.kind === "xpress" ? "Deed Xpress collection" : "Collect at the shop"} · free</strong>
              <span className="t-muted">{l.name}</span>
            </span>
          </label>
        ))}
        <label className="option-card">
          <input type="radio" name="where" checked={delivery} onChange={() => setChoice("delivery")} />
          <span className="option-text">
            <strong>Delivery · KES {KES.format(deliveryFee)}</strong>
            <span className="t-muted">Nairobi</span>
          </span>
        </label>
      </fieldset>
      {err("locationId")}
      {delivery ? (
        <div className="form-grid">
          <div className="field">
            <label htmlFor="recipient">Who should the rider ask for?</label>
            <input id="recipient" name="recipient" defaultValue={defaultName} />
            {err("recipient")}
          </div>
          <div className="field">
            <label htmlFor="addressPhone">Their phone</label>
            <input id="addressPhone" name="addressPhone" type="tel" defaultValue={defaultPhone} />
            {err("phone")}
          </div>
          <input type="hidden" name="county" value="Nairobi" />
          <div className="field">
            <label htmlFor="town">Town or estate</label>
            <input id="town" name="town" />
            {err("town")}
          </div>
          <div className="field">
            <label htmlFor="street">Street or building</label>
            <input id="street" name="street" />
            {err("street")}
          </div>
          <div className="field full">
            <label htmlFor="landmark">Landmark (optional)</label>
            <input id="landmark" name="landmark" />
          </div>
        </div>
      ) : null}
      <p className="t-body2">
        No payment now. We check with our partner within 4 working hours and send you a payment request by SMS.
      </p>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Reserving…" : "Reserve without paying"}
      </button>
    </form>
  );
}
