"use client";

import Link from "@/components/StoreLink";
import { useState } from "react";

import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

interface Option {
  id: string;
  label: string;
  price: number;
}

const T = texts({
  en: {
    savingFor: "Saving for",
    priceToday: (a: string) => `KES ${a} excl. VAT · price today; if it falls while you save, you pay less`,
    payOff: "Pay it off in",
    months: "Months",
    monthsUnit: "months",
    perMonth: "to save a month · or any amount, any day",
    start: "Start my plan",
    note: (a: string) => `Every top-up counts towards the KES ${a}, from KES {minTopUp}. No interest, no credit check. Collect the day it's paid.`,
  },
  sw: {
    savingFor: "Unawekea akiba",
    priceToday: (a: string) => `KES ${a} bila VAT · bei ya leo; ikishuka unapoweka akiba, unalipa kidogo`,
    payOff: "Maliza kulipa ndani ya",
    months: "Miezi",
    monthsUnit: "miezi",
    perMonth: "kuweka kila mwezi · au kiasi chochote, siku yoyote",
    start: "Anza mpango wangu",
    note: (a: string) => `Kila malipo yanahesabiwa kwenye KES ${a}, kuanzia KES {minTopUp}. Hakuna riba, hakuna ukaguzi wa mkopo. Ichukue siku utakapomaliza kulipa.`,
  },
});

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const MONTHS = [2, 3, 6, 9];
const round50 = (n: number) => Math.ceil(n / 50) * 50;

/**
 * The honest planner (A1.18): pick the laptop, choose how long, see what to
 * save each month. It's a savings plan, never credit: you collect when it's paid.
 */
export function Planner({ options, initialId }: { options: Option[]; initialId?: string }) {
  const t = T[useLang()];
  const [id, setId] = useState(initialId && options.some((o) => o.id === initialId) ? initialId : options[0]?.id);
  const [months, setMonths] = useState(6);
  const o = options.find((x) => x.id === id);
  if (!o) return null;
  const monthly = round50(o.price / months);

  return (
    <div className="card planner">
      <label className="planner-product">
        <span className="visually-hidden">{t.savingFor}</span>
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {options.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <span className="t-small t-muted">{t.priceToday(KES.format(o.price))}</span>
      </label>
      <p className="eyebrow" style={{ color: "var(--muted)" }}>
        {t.payOff}
      </p>
      <div className="segments" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }} role="radiogroup" aria-label={t.months}>
        {MONTHS.map((m) => (
          <label key={m} className="segment">
            <input type="radio" name="months" checked={months === m} onChange={() => setMonths(m)} />
            <span className="segment-label">{m}</span>
            <span className="segment-delta">{t.monthsUnit}</span>
          </label>
        ))}
      </div>
      <div className="planner-amount" aria-live="polite">
        <span className="price" style={{ fontSize: 34 }}>
          KES {KES.format(monthly)}
        </span>
        <span className="t-small t-muted">{t.perMonth}</span>
      </div>
      <div className="planner-bars" aria-hidden="true">
        {Array.from({ length: months }, (_, i) => (
          <span key={i} className={i === 0 ? "is-on" : ""} />
        ))}
      </div>
      <Link href={`/account/lipa-pole-pole/new?product=${encodeURIComponent(o.id)}&months=${months}`} className="btn btn-primary btn-lg btn-block">
        {t.start}
      </Link>
      <p className="t-small t-muted">{t.note(KES.format(o.price))}</p>
    </div>
  );
}
