"use client";

import Link from "next/link";
import { type ReactNode, useState, useTransition } from "react";

import { mockDropPriceAction, setAlertAction, toggleSavedAction } from "@/app/[lang]/account/saved/actions";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** One saved item (A3.11): price now, a price alert, remove. */
export function SavedRow({ id, name, href, price, savedPrice, alertBelow, available, mock, cart, icon }: { id: string; name: string; href: string | null; price: number | null; savedPrice: number | null; alertBelow: number | null; available: boolean; mock: boolean; cart: ReactNode; icon: ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(alertBelow ? String(alertBelow) : price ? String(Math.round((price * 0.9) / 500) * 500) : "");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [busy, start] = useTransition();
  const dropped = price !== null && savedPrice !== null && price < savedPrice;
  return (
    <li className="saved-row">
      <span className="saved-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="saved-text">
        {href ? (
          <Link href={href}>
            <strong>{name}</strong>
          </Link>
        ) : (
          <strong>{name}</strong>
        )}
        {price === null ? (
          <span className="t-small t-muted">No longer on the store</span>
        ) : dropped ? (
          <span className="t-small t-success">
            Price dropped to {KES.format(price)} <s className="t-muted">{KES.format(savedPrice!)}</s>
          </span>
        ) : alertBelow ? (
          <span className="t-small t-muted">
            KES {KES.format(price)} · alert below KES {KES.format(alertBelow)}
          </span>
        ) : (
          <span className="t-small t-muted">KES {KES.format(price)}{available ? "" : " · out of stock"}</span>
        )}
        {editing ? (
          <span className="saved-alert">
            <label className="visually-hidden" htmlFor={`alert-${id}`}>
              Alert me below (KES)
            </label>
            <input id={`alert-${id}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => start(async () => { const r = await setAlertAction(id, amount); setMsg(r); if (r.ok) setEditing(false); })}>
              Set alert
            </button>
          </span>
        ) : (
          <span className="saved-links">
            {price !== null ? (
              <button type="button" className="link-btn" onClick={() => setEditing(true)}>
                {alertBelow ? "Change alert" : "Alert me if it drops"}
              </button>
            ) : null}
            {alertBelow ? (
              <button type="button" className="link-btn" disabled={busy} onClick={() => start(async () => setMsg(await setAlertAction(id, "")))}>
                Stop alert
              </button>
            ) : null}
            <button type="button" className="link-btn" disabled={busy} onClick={() => start(async () => { await toggleSavedAction(id); })}>
              Remove
            </button>
            {mock && price !== null ? (
              <button type="button" className="chip chip-sm" disabled={busy} onClick={() => start(() => mockDropPriceAction(id))}>
                Test: ERP drops price 15%
              </button>
            ) : null}
          </span>
        )}
        {msg?.error ? <span className="t-small" style={{ color: "var(--error)" }}>{msg.error}</span> : msg?.ok ? <span className="t-small t-success">{msg.ok}</span> : null}
      </span>
      {dropped && available && href ? (
        <Link href={href} className="save-heart saved-cart" aria-label={`Buy ${name}`}>
          {cart}
        </Link>
      ) : null}
    </li>
  );
}
