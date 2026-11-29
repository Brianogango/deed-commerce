"use client";

import { type ReactNode, useActionState, useEffect, useId, useState } from "react";

import { type AddState, addToCartAction } from "@/app/cart/actions";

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

interface Props {
  options: BuyOption[];
  productId: string;
  productName: string;
  pageUrl: string;
  whatsappNumber: string;
  maxQuantity: number;
  commerce: boolean;
  /** Phase 3: partner items are reserved, then paid once Deed confirms (A2.8). */
  reserveHref?: string;
  icons: { whatsapp: ReactNode; cart: ReactNode };
}

/**
 * The same model, stocked and vendor-sourced (§3): two choices on one page.
 * The stocked option comes first and is pre-selected; the vendor option shows
 * its own price and lead time. They never share a price.
 *
 * Phase 2: the stocked option goes in the cart and is paid by M-Pesa. A
 * partner item is confirmed before payment (A2.8, Phase 3), so until then it
 * is ordered on WhatsApp.
 */
export function BuyOptions({ options, productId, productName, pageUrl, whatsappNumber, maxQuantity, commerce, reserveHref, icons }: Props) {
  const first = options.find((o) => o.orderable);
  const [selected, setSelected] = useState(first?.id);
  const [qty, setQty] = useState(1);
  const formId = useId();
  const [added, addAction, adding] = useActionState<AddState, FormData>(addToCartAction, { status: "idle" });
  useEffect(() => {
    if (added.status === "added") window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: added.count } }));
  }, [added]);

  const chosen = options.find((o) => o.id === selected);
  const viaCart = commerce && chosen?.id === "stocked";
  const viaReserve = commerce && chosen?.id === "vendor" && chosen.orderable && reserveHref;
  const message = chosen ? [`Hello Deed, I'd like to order:`, productName, `${chosen.title} · KES ${KES.format(chosen.price)}`, pageUrl].join("\n") : "";
  const wa = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;

  return (
    <div className="buy-options">
      {options.length > 1 ? (
        <fieldset className="option-cards">
          <legend className="visually-hidden">How you&apos;d like it</legend>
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

      {!chosen ? (
        <button type="button" className="btn btn-lg btn-block" disabled>
          Out of stock
        </button>
      ) : viaCart ? (
        <form id={formId} action={addAction} className="buy-form">
          <input type="hidden" name="productId" value={productId} />
          {maxQuantity > 1 ? (
            <div className="stepper" aria-label="Quantity">
              <button type="button" aria-label="One fewer" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1}>
                −
              </button>
              <input name="quantity" value={qty} readOnly aria-label="Quantity" />
              <button type="button" aria-label="One more" onClick={() => setQty((q) => Math.min(maxQuantity, q + 1))} disabled={qty >= maxQuantity}>
                +
              </button>
            </div>
          ) : (
            <input type="hidden" name="quantity" value={1} />
          )}
          <button type="submit" name="intent" value="cart" className="btn btn-primary btn-lg" disabled={adding} aria-busy={adding} style={{ flex: 1 }}>
            {icons.cart} {adding ? "Adding…" : "Add to cart"}
          </button>
        </form>
      ) : viaReserve ? (
        <a className="btn btn-primary btn-lg btn-block" href={reserveHref}>
          Reserve without paying
        </a>
      ) : (
        <a className="btn btn-primary btn-lg btn-block" href={wa} rel="noopener">
          {icons.whatsapp} Order on WhatsApp
        </a>
      )}
      {viaReserve ? <p className="t-small t-muted">No payment now. We confirm stock and price with our partner, then send you a payment request.</p> : null}
      {viaCart ? (
        <p className="t-small t-muted" role="status">
          {added.status === "added" ? (
            <>
              Added to your cart · <a href="/cart">View cart ›</a>
            </>
          ) : added.status === "error" ? (
            <span style={{ color: "var(--error)" }}>{added.message}</span>
          ) : null}
        </p>
      ) : null}

      {chosen ? (
        <div className="buy-bar" role="region" aria-label="Buy this item">
          <div className="buy-bar-price">
            <span className="price">KES {KES.format(chosen.price * (viaCart ? qty : 1))}</span>
            <span>{chosen.id === "stocked" ? "Collect today" : chosen.detail.split(" · ")[0]}</span>
          </div>
          {viaCart ? (
            <button type="submit" form={formId} name="intent" value="buy" className="btn btn-primary" disabled={adding}>
              Buy with M-Pesa
            </button>
          ) : viaReserve ? (
            <a className="btn btn-primary" href={reserveHref}>
              Reserve
            </a>
          ) : (
            <a className="btn btn-primary" href={wa} rel="noopener">
              {icons.whatsapp} Order on WhatsApp
            </a>
          )}
        </div>
      ) : null}
    </div>
  );
}
