"use client";

import { type ReactNode, useActionState, useEffect, useId, useState } from "react";

import { type AddState, addToCartAction } from "@/app/[lang]/cart/actions";
import { flyToCart, galleryPicture } from "@/lib/fly";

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

export interface BuyText {
  orderMessage: string;
  howYoudLike: string;
  outOfStock: string;
  quantity: string;
  fewer: string;
  more: string;
  adding: string;
  addToCart: string;
  reserve: string;
  reserveShort: string;
  orderWhatsapp: string;
  reserveNote: string;
  added: string;
  viewCart: string;
  buyThis: string;
  collectToday: string;
  buyMpesa: string;
}

interface Props {
  t: BuyText;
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
export function BuyOptions({ options, productId, productName, pageUrl, whatsappNumber, maxQuantity, commerce, reserveHref, icons, t }: Props) {
  const first = options.find((o) => o.orderable);
  const [selected, setSelected] = useState(first?.id);
  const [qty, setQty] = useState(1);
  const formId = useId();
  const [added, addAction, adding] = useActionState<AddState, FormData>(addToCartAction, { status: "idle" });
  useEffect(() => {
    if (added.status !== "added") return;
    flyToCart(galleryPicture());
    window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: added.count } }));
  }, [added]);

  const chosen = options.find((o) => o.id === selected);
  const viaCart = commerce && chosen?.id === "stocked";
  const viaReserve = commerce && chosen?.id === "vendor" && chosen.orderable && reserveHref;
  const message = chosen ? [t.orderMessage, productName, `${chosen.title} · KES ${KES.format(chosen.price)}`, pageUrl].join("\n") : "";
  const wa = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;

  return (
    <div className="buy-options">
      {options.length > 1 ? (
        <fieldset className="option-cards">
          <legend className="visually-hidden">{t.howYoudLike}</legend>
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
          {t.outOfStock}
        </button>
      ) : viaCart ? (
        <form id={formId} action={addAction} className="buy-form">
          <input type="hidden" name="productId" value={productId} />
          {maxQuantity > 1 ? (
            <div className="stepper" aria-label={t.quantity}>
              <button type="button" aria-label={t.fewer} onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1}>
                −
              </button>
              <input name="quantity" value={qty} readOnly aria-label={t.quantity} />
              <button type="button" aria-label={t.more} onClick={() => setQty((q) => Math.min(maxQuantity, q + 1))} disabled={qty >= maxQuantity}>
                +
              </button>
            </div>
          ) : (
            <input type="hidden" name="quantity" value={1} />
          )}
          <button type="submit" name="intent" value="cart" className="btn btn-primary btn-lg" disabled={adding} aria-busy={adding} style={{ flex: 1 }}>
            {icons.cart} {adding ? t.adding : t.addToCart}
          </button>
        </form>
      ) : viaReserve ? (
        <a className="btn btn-primary btn-lg btn-block" href={reserveHref}>
          {t.reserve}
        </a>
      ) : (
        <a className="btn btn-primary btn-lg btn-block" href={wa} rel="noopener">
          {icons.whatsapp} {t.orderWhatsapp}
        </a>
      )}
      {viaReserve ? <p className="t-small t-muted">{t.reserveNote}</p> : null}
      {viaCart ? (
        <p className="t-small t-muted" role="status">
          {added.status === "added" ? (
            <>
              {t.added} <a href="/cart">{t.viewCart}</a>
            </>
          ) : added.status === "error" ? (
            <span style={{ color: "var(--error)" }}>{added.message}</span>
          ) : null}
        </p>
      ) : null}

      {chosen ? (
        <div className="buy-bar" role="region" aria-label={t.buyThis}>
          <div className="buy-bar-price">
            <span className="price">KES {KES.format(chosen.price * (viaCart ? qty : 1))}</span>
            <span>{chosen.id === "stocked" ? t.collectToday : chosen.detail.split(" · ")[0]}</span>
          </div>
          {viaCart ? (
            <button type="submit" form={formId} name="intent" value="buy" className="btn btn-primary" disabled={adding}>
              {t.buyMpesa}
            </button>
          ) : viaReserve ? (
            <a className="btn btn-primary" href={reserveHref}>
              {t.reserveShort}
            </a>
          ) : (
            <a className="btn btn-primary" href={wa} rel="noopener">
              {icons.whatsapp} {t.orderWhatsapp}
            </a>
          )}
        </div>
      ) : null}
    </div>
  );
}
