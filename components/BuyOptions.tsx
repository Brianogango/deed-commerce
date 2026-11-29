"use client";

import { type ReactNode, useState } from "react";

export interface BuyOption {
  id: "stocked" | "vendor";
  title: string;
  detail: string;
  /** Green "Collect today" style detail. */
  good: boolean;
  price: number;
  orderable: boolean;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/**
 * The same model, stocked and vendor-sourced (§3): two choices on one page.
 * The stocked option comes first and is pre-selected; the vendor option shows
 * its own price and lead time. They never share a price.
 *
 * Phase 1: the order goes to WhatsApp with the choice written out.
 */
export function BuyOptions({ options, productName, pageUrl, whatsappNumber, whatsappIcon }: { options: BuyOption[]; productName: string; pageUrl: string; whatsappNumber: string; whatsappIcon: ReactNode }) {
  const first = options.find((o) => o.orderable);
  const [selected, setSelected] = useState(first?.id);
  const chosen = options.find((o) => o.id === selected);

  const message = chosen
    ? [`Hello Deed, I'd like to order:`, productName, `${chosen.title} · KES ${KES.format(chosen.price)}`, pageUrl].join("\n")
    : "";

  return (
    <div className="buy-options">
      {options.length > 1 ? (
        <fieldset className="option-cards">
          <legend className="visually-hidden">How you'd like it</legend>
          {options.map((o) => (
            <label key={o.id} className={`option-card${o.orderable ? "" : " is-disabled"}`}>
              <input type="radio" name="buy-option" value={o.id} checked={selected === o.id} disabled={!o.orderable} onChange={() => setSelected(o.id)} />
              <span className="option-text">
                <strong>{o.title}</strong>
                <span className={o.good ? "t-success" : "t-muted"}>{o.detail}</span>
              </span>
              <span className="price">KES {KES.format(o.price)}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {chosen ? (
        <div className="buy-bar" role="region" aria-label="Order this item">
          <div className="buy-bar-price">
            <span className="price">KES {KES.format(chosen.price)}</span>
            <span>{chosen.id === "stocked" ? "Collect today" : chosen.detail.split(" · ")[0]}</span>
          </div>
          <a className="btn btn-primary" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`} rel="noopener">
            {whatsappIcon} Order on WhatsApp
          </a>
        </div>
      ) : null}
      {chosen ? (
        <a className="btn btn-primary btn-lg btn-block" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`} rel="noopener">
          {whatsappIcon} Order on WhatsApp
        </a>
      ) : (
        <button type="button" className="btn btn-lg btn-block" disabled>
          Out of stock
        </button>
      )}
    </div>
  );
}
