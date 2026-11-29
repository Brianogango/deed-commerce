"use client";

import { type ReactNode, useActionState, useEffect, useId, useMemo, useState } from "react";

import { type AddState, addToCartAction } from "@/app/cart/actions";

interface Option {
  id: string;
  label: string;
  priceDelta: number;
  included: boolean;
}
interface Group {
  id: string;
  label: string;
  options: Option[];
}

interface Props {
  basePrice: number;
  /** Normal price when a campaign is running, for the struck price. */
  referencePrice?: number;
  groups: Group[];
  available: boolean;
  readyDays: number;
  productName: string;
  serialMasked: string;
  pageUrl: string;
  whatsappNumber: string;
  icons: { whatsapp: ReactNode; location: ReactNode; truck: ReactNode; shield: ReactNode; cart: ReactNode };
  warrantyLabel: string;
  /** Phase 2: add to cart and pay by M-Pesa. Phase 1: order on WhatsApp. */
  commerce: boolean;
  productId: string;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const kes = (n: number) => `KES ${KES.format(n)}`;
const delta = (n: number) => (n === 0 ? "Included" : `${n > 0 ? "+" : "−"} ${KES.format(Math.abs(n))}`);

/**
 * Upgrades on a renewed unit (§3, §14.4): segmented choices, each showing its
 * price change; the total and the availability line update in place.
 * Choosing an upgrade means an ERP reconfiguration job, so the page says
 * "Ready tomorrow · after the upgrade" instead of "Collect today".
 *
 * Phase 2: "Add to cart" or "Buy with M-Pesa" (the phone buy bar) with this
 * build; buying creates the ERP reconfiguration job. Phase 1 sends the exact
 * unit and build to WhatsApp instead.
 */
export function Configurator(props: Props) {
  const { basePrice, referencePrice, groups, available, readyDays, productName, serialMasked, pageUrl, whatsappNumber, icons, warrantyLabel, commerce, productId } = props;
  const formId = useId();
  const [added, addAction, adding] = useActionState<AddState, FormData>(addToCartAction, { status: "idle" });
  useEffect(() => {
    if (added.status === "added") window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: added.count } }));
  }, [added]);
  const [choice, setChoice] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.map((g) => [g.id, g.options.find((o) => o.included)!.id])),
  );

  const chosen = useMemo(() => groups.map((g) => ({ group: g, option: g.options.find((o) => o.id === choice[g.id])! })), [groups, choice]);
  const extra = chosen.reduce((n, c) => n + c.option.priceDelta, 0);
  const total = basePrice + extra;
  const upgraded = chosen.some((c) => !c.option.included);
  const readyLine = upgraded ? (readyDays <= 1 ? "Ready tomorrow · after the upgrade" : `Ready in ${readyDays} days · after the upgrade`) : "In stock at Deed · Collect today";

  const message = [
    `Hello Deed, I'd like to order this laptop:`,
    `${productName}`,
    `Serial ending ${serialMasked.replace(/•/g, "")}`,
    ...chosen.filter((c) => !c.option.included).map((c) => `${c.group.label}: ${c.option.label} (${delta(c.option.priceDelta)})`),
    `Price shown: ${kes(total)}`,
    pageUrl,
  ].join("\n");

  return (
    <div className="configurator">
      <div className="config-price" aria-live="polite">
        <span className="price" style={{ fontSize: 30 }}>
          {kes(total)}
        </span>
        {referencePrice && !upgraded ? <span className="price-was">{kes(referencePrice)}</span> : null}
        {extra !== 0 ? <span className="config-delta">{delta(extra)} for your upgrades</span> : null}
      </div>

      {groups.map((g, i) => (
        <fieldset key={g.id} className="segmented">
          <legend className="eyebrow segmented-legend">
            {g.label}
            {i === 0 ? <a href="/help#memory-and-storage">Which do I need?</a> : null}
          </legend>
          <div className="segments" style={{ gridTemplateColumns: `repeat(${g.options.length}, minmax(0, 1fr))` }}>
            {g.options.map((o) => (
              <label key={o.id} className="segment">
                <input
                  type="radio"
                  name={g.id}
                  value={o.id}
                  checked={choice[g.id] === o.id}
                  onChange={() => setChoice((c) => ({ ...c, [g.id]: o.id }))}
                  disabled={!available}
                />
                <span className="segment-label">{o.label}</span>
                <span className="segment-delta">{delta(o.priceDelta)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      {available && commerce ? (
        <form id={formId} action={addAction} className="stack-3">
          <input type="hidden" name="productId" value={productId} />
          {chosen.filter((c) => !c.option.included).map((c) => (
            <input key={c.option.id} type="hidden" name="upgrade" value={c.option.id} />
          ))}
          <button type="submit" name="intent" value="cart" className="btn btn-primary btn-lg btn-block" disabled={adding} aria-busy={adding}>
            {icons.cart} {adding ? "Adding…" : "Add to cart"}
          </button>
          <p className="t-small t-muted" role="status" style={{ textAlign: "center" }}>
            {added.status === "added" ? (
              <>
                Added to your cart · <a href="/cart">View cart ›</a>
              </>
            ) : added.status === "error" ? (
              <span style={{ color: "var(--error)" }}>{added.message}</span>
            ) : (
              <>
                Held for you only once you pay. <a href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`}>Questions? WhatsApp us ›</a>
              </>
            )}
          </p>
        </form>
      ) : available ? (
        <>
          <a className="btn btn-primary btn-lg btn-block" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`} rel="noopener">
            {icons.whatsapp} Order on WhatsApp
          </a>
          <p className="t-small t-muted" style={{ textAlign: "center" }}>
            We confirm the price and that this unit is still free before you pay.
          </p>
        </>
      ) : null}

      {available ? (
        <div className="buy-bar" role="region" aria-label="Buy this laptop">
          <div className="buy-bar-price">
            <span className="price">{kes(total)}</span>
            <span>{upgraded ? readyLine : "Collect today"}</span>
          </div>
          {commerce ? (
            <button type="submit" form={formId} name="intent" value="buy" className="btn btn-primary" disabled={adding}>
              Buy with M-Pesa
            </button>
          ) : (
            <a className="btn btn-primary" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`} rel="noopener">
              {icons.whatsapp} Order on WhatsApp
            </a>
          )}
        </div>
      ) : null}

      <ul className="promise-tiles">
        <li>
          {icons.location}
          <span className={upgraded ? "" : "t-success"}>{available ? readyLine : "Sold"}</span>
        </li>
        <li>
          {icons.truck}
          <span>Nairobi delivery</span>
        </li>
        <li>
          {icons.shield}
          <span>{warrantyLabel}</span>
        </li>
      </ul>
    </div>
  );
}
