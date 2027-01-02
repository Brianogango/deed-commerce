"use client";

import { useLang } from "@/components/LangProvider";
import { type ReactNode, useActionState, useEffect, useId, useRef, useState } from "react";

import { CollectWhen, type Held } from "@/components/CollectWhen";
import { type AddState, addToCartAction } from "@/app/[lang]/cart/actions";

import { useBuyRowAway } from "./useBuyRowAway";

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
  /** "{own} in stock now, {rest} in {days} working days" */
  splitReady: string;
  askPrice: string;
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
  /** Deed's stock, then what can be ordered in. */
  maxQuantity: number;
  /** Deed's own stock; more than this is ordered in. */
  stockQty: number;
  /** Where that stock is, for "Collect today / Monday" (components/CollectWhen.tsx). */
  held?: Held;
  /** Can be ordered in: at this price, ready in these working days ("2–3"). */
  orderIn?: { price: number; days: string };
  /** No current price: ask on WhatsApp. */
  askForPrice?: boolean;
  commerce: boolean;
  icons: { whatsapp: ReactNode; cart: ReactNode };
}

/**
 * How to buy (§3): Deed's stock when it has some, otherwise ordered in with a
 * ready date. Either way it goes in the cart and is paid at checkout. More
 * than Deed holds is ordered in for the rest, shown as "2 ready today, 3 in
 * 2–3 working days". The customer is never told where an item comes from.
 */
export function BuyOptions({ options, productId, productName, pageUrl, whatsappNumber, maxQuantity, stockQty, held, orderIn, askForPrice, commerce, icons, t }: Props) {
  const lang = useLang();
  const first = options.find((o) => o.orderable);
  const [selected, setSelected] = useState(first?.id);
  const [qty, setQty] = useState(1);
  const formId = useId();
  const buyRow = useRef<HTMLFormElement>(null);
  const away = useBuyRowAway(buyRow);
  const [added, addAction, adding] = useActionState<AddState, FormData>(addToCartAction, { status: "idle" });
  useEffect(() => {
    if (added.status !== "added") return;
    void import("@/lib/fly").then(({ flyToCart, galleryPicture }) => flyToCart(galleryPicture())).catch(() => {});
    window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: added.count, added: [productId] } }));
  }, [added]);

  const chosen = options.find((o) => o.id === selected);
  const viaCart = commerce && Boolean(chosen?.orderable);
  const message = chosen ? [t.orderMessage, productName, `${chosen.title} · KES ${KES.format(chosen.price)}`, pageUrl].join("\n") : [t.orderMessage, productName, pageUrl].join("\n");
  const wa = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
  // Deed's stock first at its price; the rest ordered in.
  const own = chosen?.id === "stocked" ? Math.min(stockQty, qty) : 0;
  const rest = qty - own;
  const total = chosen ? own * chosen.price + rest * (orderIn?.price ?? chosen.price) : 0;
  const split = chosen?.id === "stocked" && rest > 0 && orderIn ? orderIn.days === "express"
    ? (lang === "sw" ? `${own} zipo sasa. Thibitisha upatikanaji wa ${rest} zaidi.` : `${own} in stock now. Confirm availability for ${rest} more.`)
    : t.splitReady.replace("{own}", String(own)).replace("{rest}", String(rest)).replace("{days}", orderIn.days) : null;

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
                <span className={o.good ? "t-success" : "t-muted"}>{o.id === "stocked" && o.orderable && held ? <CollectWhen stock={held} template={`{when} · ${o.detail}`} fallback={o.detail} /> : o.detail}</span>
              </span>
              <span className="price">KES {KES.format(o.price)}</span>
            </label>
          ))}
        </fieldset>
      ) : null}

      {!chosen && askForPrice ? (
        <a className="btn btn-primary btn-lg btn-block" href={wa} rel="noopener">
          {icons.whatsapp} {t.askPrice}
        </a>
      ) : !chosen || !chosen.orderable ? (
        <button type="button" className="btn btn-lg btn-block" disabled>
          {t.outOfStock}
        </button>
      ) : viaCart ? (
        <form id={formId} action={addAction} className="buy-form" ref={buyRow}>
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
      ) : (
        <a className="btn btn-primary btn-lg btn-block" href={wa} rel="noopener">
          {icons.whatsapp} {t.orderWhatsapp}
        </a>
      )}
      {viaCart && rest > 0 && orderIn?.days === "express" ? (
        <a className="btn btn-outline btn-block" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent([
          lang === "sw" ? "Tafadhali thibitisha upatikanaji na muda wa kuletewa." : "Please confirm stock and the earliest delivery time.",
          `${qty} × ${productName}`, pageUrl,
        ].join("\n"))}`} rel="noopener">
          {icons.whatsapp} {lang === "sw" ? "Thibitisha kwa WhatsApp" : "Check stock on WhatsApp"}
        </a>
      ) : null}
      {split ? <p className="t-small t-muted">{split}</p> : null}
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

      {chosen?.orderable ? (
        <div className={`buy-bar product-purchase-bar${away && viaCart ? " is-away" : ""}`} role="region" aria-label={t.buyThis}>
          <div className="buy-bar-price">
            <span className="price">KES {KES.format(viaCart ? total : chosen.price)} <small>{lang === "sw" ? "bila VAT" : "excl. VAT"}</small></span>
            <span>{split ?? (chosen.id === "stocked" ? <CollectWhen stock={held ?? []} fallback={t.collectToday} /> : chosen.detail.split(" · ")[0])}</span>
          </div>
          {viaCart ? (
            <>
              <button type="submit" form={formId} name="intent" value="cart" className="btn btn-outline buy-bar-cart" disabled={adding} aria-busy={adding}>
                {icons.cart} {t.addToCart}
              </button>
              <button type="submit" form={formId} name="intent" value="buy" className="btn btn-primary" disabled={adding} aria-busy={adding}>
                {t.buyMpesa}
              </button>
            </>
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
