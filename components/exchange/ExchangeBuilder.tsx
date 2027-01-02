"use client";

import { type ReactNode, useActionState, useState } from "react";

import { requestExchangeAction } from "@/app/[lang]/account/exchange/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    swapThis: "Swap this",
    paid: (a: string) => `paid ${a}`,
    forThis: "For this",
    newItemGroup: "New item",
    nothing: "Nothing in stock to swap for right now. Visit the shop and we'll help.",
    newItem: "New item",
    creditFor: (s: string) => `Credit for your ${s}`,
    youPay: "You pay",
    youGet: "You get as credit",
    within: (until: string, months: number) => `Within {exchangeDays} days of receiving it (until ${until}), unmarked. Warranty moves to the new ${months ? `item: ${months} months from hand-over` : "item"}.`,
    payDiff: " You pay the difference by M-Pesa when you collect.",
    creditDiff: " The difference is added to your account as Deed credit.",
    unmarked: "It's unmarked and complete, with its charger and box.",
    sending: "Sending…",
    request: "Request exchange",
  },
  sw: {
    swapThis: "Badilisha hiki",
    paid: (a: string) => `ulilipa ${a}`,
    forThis: "Kwa hiki",
    newItemGroup: "Bidhaa mpya",
    nothing: "Hakuna kitu stoo cha kubadilisha kwa sasa. Tembelea duka tutakusaidia.",
    newItem: "Bidhaa mpya",
    creditFor: (s: string) => `Salio la ${s} yako`,
    youPay: "Unalipa",
    youGet: "Unapata kama salio",
    within: (until: string, months: number) => `Ndani ya siku {exchangeDays} tangu uipokee (hadi ${until}), bila alama. Dhamana inahamia kwenye ${months ? `bidhaa mpya: miezi ${months} tangu kukabidhiwa` : "bidhaa mpya"}.`,
    payDiff: " Unalipa tofauti kwa M-Pesa unapochukua.",
    creditDiff: " Tofauti inaongezwa kwenye akaunti yako kama salio la Deed.",
    unmarked: "Haina alama na imekamilika, pamoja na chaja na boksi lake.",
    sending: "Inatuma…",
    request: "Omba kubadilisha",
  },
});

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
  const t = T[useLang()];
  const [state, action, pending] = useActionState(requestExchangeAction, {});
  const [pick, setPick] = useState(options[0]?.id ?? "");
  const [unmarked, setUnmarked] = useState(false);
  const chosen = options.find((o) => o.id === pick);
  const diff = chosen ? chosen.price - paid : 0;
  const short = oldName.split(" · ")[0]!.split(" ").slice(-1)[0];
  return (
    <form action={action} className="exchange stack-3">
      <input type="hidden" name="item" value={itemId} />
      <h2 className="t-h3">{t.swapThis}</h2>
      <div className="card exchange-item">
        <span className="exchange-icon" aria-hidden="true">
          {icon}
        </span>
        <span>
          <strong>{oldName}</strong>
          <span className="t-small t-muted">
            {oldSpecs ? `${oldSpecs} · ` : ""}{t.paid(KES.format(paid))}
          </span>
        </span>
      </div>

      <h2 className="t-h3">{t.forThis}</h2>
      {options.length ? (
        <div className="exchange-options" role="radiogroup" aria-label={t.newItemGroup}>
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
        <p className="t-body2">{t.nothing}</p>
      )}

      {chosen ? (
        <dl className="card summary-rows exchange-sum">
          <div>
            <dt>{t.newItem}</dt>
            <dd>{KES.format(chosen.price)}</dd>
          </div>
          <div>
            <dt>{t.creditFor(short ?? "")}</dt>
            <dd>− {KES.format(paid)}</dd>
          </div>
          <div className="summary-total">
            <dt>{diff >= 0 ? t.youPay : t.youGet}</dt>
            <dd className="price">KES {KES.format(Math.abs(diff))}</dd>
          </div>
        </dl>
      ) : null}
      <p className="t-small t-muted">
        {t.within(until, chosen?.warrantyMonths ?? 0)}
        {diff > 0 ? t.payDiff : diff < 0 ? t.creditDiff : ""}
      </p>
      <label className="check-row">
        <input type="checkbox" name="unmarked" checked={unmarked} onChange={(e) => setUnmarked(e.target.checked)} /> {t.unmarked}
      </label>
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending || !chosen || !unmarked} aria-busy={pending}>
        {pending ? t.sending : t.request}
      </button>
    </form>
  );
}
