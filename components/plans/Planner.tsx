"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";

import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

interface Option {
  id: string;
  /** Short name, e.g. "ThinkPad T480 · Grade A". */
  name: string;
  /** The rest of the specification, one line. */
  detail: string;
  price: number;
  image?: string;
}

const T = texts({
  en: {
    savingFor: "Saving for",
    priceToday: (a: string) => `KES ${a} · today's price; you pay less if it drops`,
    change: "Change",
    choose: "Choose a laptop",
    payOff: "Pay it off in",
    months: "Months",
    monthsUnit: "months",
    perMonth: "to save a month · or any amount, any day",
    startWith: (a: string) => `Start with KES ${a} today`,
    note: "No interest, no credit check. Collect the day it's paid.",
  },
  sw: {
    savingFor: "Unawekea akiba",
    priceToday: (a: string) => `KES ${a} · bei ya leo; ikishuka, unalipa kidogo`,
    change: "Badilisha",
    choose: "Chagua laptop",
    payOff: "Maliza kulipa ndani ya",
    months: "Miezi",
    monthsUnit: "miezi",
    perMonth: "kuweka kila mwezi · au kiasi chochote, siku yoyote",
    startWith: (a: string) => `Anza na KES ${a} leo`,
    note: "Hakuna riba, hakuna ukaguzi wa mkopo. Ichukue siku utakapomaliza kulipa.",
  },
});

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const MONTHS = [2, 3, 6, 9];
const round50 = (n: number) => Math.ceil(n / 50) * 50;

/**
 * The honest planner (A1.18): pick the laptop, choose how long, see what to
 * save each month. It's a savings plan, never credit: you collect when it's paid.
 */
export function Planner({ options, initialId, icon }: { options: Option[]; initialId?: string; icon?: ReactNode }) {
  const t = T[useLang()];
  const [id, setId] = useState(initialId && options.some((o) => o.id === initialId) ? initialId : options[0]?.id);
  const [months, setMonths] = useState(6);
  const [choosing, setChoosing] = useState(false);
  const o = options.find((x) => x.id === id);
  if (!o) return null;
  const monthly = round50(o.price / months);
  const start = Math.max(500, round50(o.price * 0.1));

  return (
    <div className="card planner">
      {/* The laptop being saved for, as in the design: photo, short name, price, "Change". */}
      <div className="planner-product">
        <span className="planner-thumb">{o.image ? <img src={o.image} alt="" width={64} height={51} loading="lazy" decoding="async" /> : icon}</span>
        <span className="planner-product-text">
          <span className="visually-hidden">{t.savingFor} </span>
          <strong className="planner-name">{o.name}</strong>
          {o.detail ? <span className="planner-detail">{o.detail}</span> : null}
          <span className="t-small t-muted">{t.priceToday(KES.format(o.price))}</span>
        </span>
        {options.length > 1 ? (
          <button type="button" className="planner-change" aria-expanded={choosing} aria-controls="planner-list" onClick={() => setChoosing((c) => !c)}>
            {t.change}
          </button>
        ) : null}
      </div>
      {choosing ? (
        <select
          id="planner-list"
          className="planner-list"
          aria-label={t.choose}
          size={Math.min(7, options.length)}
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setChoosing(false);
          }}
        >
          {options.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · KES {KES.format(x.price)}
            </option>
          ))}
        </select>
      ) : null}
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
      <Link href={`/account/lipa-pole-pole/new?product=${o.id}&months=${months}`} className="btn btn-primary btn-lg btn-block">
        {t.startWith(KES.format(start))}
      </Link>
      <p className="t-small t-muted">{t.note}</p>
    </div>
  );
}
