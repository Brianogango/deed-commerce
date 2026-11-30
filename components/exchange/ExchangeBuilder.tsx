"use client";

import { type ReactNode, useActionState, useState } from "react";

import { requestExchangeAction } from "@/app/[lang]/account/exchange/actions";

interface Option {
  id: string;
  name: string;
  specs: string;
  price: number;
  warrantyMonths: number;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** A3.12: swap this, for this; the difference is shown before the request. */
export function ExchangeBuilder({ itemId, oldName, oldSpecs, paid, until, options, icon }: { itemId: string; oldName: string; oldSpecs: string; paid: number; until: string; options: Option[]; icon: ReactNode }) {
  const [state, action, pending] = useActionState(requestExchangeAction, {});
  const [pick, setPick] = useState(options[0]?.id ?? "");
  const [unmarked, setUnmarked] = useState(false);
  const chosen = options.find((o) => o.id === pick);
  const diff = chosen ? chosen.price - paid : 0;
  const short = oldName.split(" · ")[0]!.split(" ").slice(-1)[0];
  return (
    <form action={action} className="exchange stack-3">
      <input type="hidden" name="item" value={itemId} />
      <h2 className="t-h3">Swap this</h2>
      <div className="card exchange-item">
        <span className="exchange-icon" aria-hidden="true">
          {icon}
        </span>
        <span>
          <strong>{oldName}</strong>
          <span className="t-small t-muted">
            {oldSpecs ? `${oldSpecs} · ` : ""}paid {KES.format(paid)}
          </span>
        </span>
      </div>

      <h2 className="t-h3">For this</h2>
      {options.length ? (
        <div className="exchange-options" role="radiogroup" aria-label="New item">
          {options.map((o) => (
            <label key={o.id} className="card exchange-item exchange-option">
              <input type="radio" name="newProduct" value={o.id} checked={pick === o.id} onChange={() => setPick(o.id)} />
              <span className="exchange-icon" aria-hidden="true">
                {icon}
              </span>
              <span>
                <strong>{o.name}</strong>
                <span className="t-small t-muted">{o.specs}</span>
              </span>
              <span className="price">{KES.format(o.price)}</span>
            </label>
          ))}
        </div>
      ) : (
        <p className="t-body2">Nothing in stock to swap for right now. Visit the shop and we&apos;ll help.</p>
      )}

      {chosen ? (
        <dl className="card summary-rows exchange-sum">
          <div>
            <dt>New item</dt>
            <dd>{KES.format(chosen.price)}</dd>
          </div>
          <div>
            <dt>Credit for your {short}</dt>
            <dd>− {KES.format(paid)}</dd>
          </div>
          <div className="summary-total">
            <dt>{diff >= 0 ? "You pay" : "You get as credit"}</dt>
            <dd className="price">KES {KES.format(Math.abs(diff))}</dd>
          </div>
        </dl>
      ) : null}
      <p className="t-small t-muted">
        Within 14 days of receiving it (until {until}), unmarked. Warranty moves to the new {chosen?.warrantyMonths ? `item: ${chosen.warrantyMonths} months from hand-over` : "item"}.
        {diff > 0 ? " You pay the difference by M-Pesa when you collect." : diff < 0 ? " The difference is added to your account as Deed credit." : ""}
      </p>
      <label className="check-row">
        <input type="checkbox" name="unmarked" checked={unmarked} onChange={(e) => setUnmarked(e.target.checked)} /> It&apos;s unmarked and complete, with its charger and box.
      </label>
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending || !chosen || !unmarked}>
        {pending ? "Sending…" : "Request exchange"}
      </button>
    </form>
  );
}
