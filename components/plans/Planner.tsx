"use client";

import Link from "next/link";
import { useState } from "react";

interface Option {
  id: string;
  label: string;
  price: number;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const MONTHS = [2, 3, 6, 9];
const round50 = (n: number) => Math.ceil(n / 50) * 50;

/**
 * The honest planner (A1.18): pick the laptop, choose how long, see what to
 * save each month. It's a savings plan, never credit: you collect when it's paid.
 */
export function Planner({ options, initialId }: { options: Option[]; initialId?: string }) {
  const [id, setId] = useState(initialId && options.some((o) => o.id === initialId) ? initialId : options[0]?.id);
  const [months, setMonths] = useState(6);
  const o = options.find((x) => x.id === id);
  if (!o) return null;
  const monthly = round50(o.price / months);
  const start = Math.max(500, round50(o.price * 0.1));

  return (
    <div className="card planner">
      <label className="planner-product">
        <span className="visually-hidden">Saving for</span>
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {options.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <span className="t-small t-muted">KES {KES.format(o.price)} · price today; if it falls while you save, you pay less</span>
      </label>
      <p className="eyebrow" style={{ color: "var(--muted)" }}>
        Pay it off in
      </p>
      <div className="segments" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }} role="radiogroup" aria-label="Months">
        {MONTHS.map((m) => (
          <label key={m} className="segment">
            <input type="radio" name="months" checked={months === m} onChange={() => setMonths(m)} />
            <span className="segment-label">{m}</span>
            <span className="segment-delta">months</span>
          </label>
        ))}
      </div>
      <div className="planner-amount" aria-live="polite">
        <span className="price" style={{ fontSize: 40 }}>
          KES {KES.format(monthly)}
        </span>
        <span className="t-small t-muted">to save a month · or any amount, any day</span>
      </div>
      <div className="planner-bars" aria-hidden="true">
        {Array.from({ length: months }, (_, i) => (
          <span key={i} className={i === 0 ? "is-on" : ""} />
        ))}
      </div>
      <Link href={`/account/lipa-pole-pole/new?product=${o.id}&months=${months}`} className="btn btn-primary btn-lg btn-block">
        Start with KES {KES.format(start)} today
      </Link>
      <p className="t-small t-muted">No interest, no credit check. Collect the day it&apos;s paid.</p>
    </div>
  );
}
