"use client";

import Link from "@/components/StoreLink";
import { type ReactNode, useState, useTransition } from "react";

import { mockDropPriceAction, setAlertAction, toggleSavedAction } from "@/app/[lang]/account/saved/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    gone: "No longer on the store",
    dropped: "Price dropped to",
    alertBelow: "alert below KES",
    outOfStock: " · out of stock",
    alertLabel: "Alert me below (KES)",
    setAlert: "Set alert",
    changeAlert: "Change alert",
    alertMe: "Alert me if it drops",
    stopAlert: "Stop alert",
    remove: "Remove",
    buy: (name: string) => `Buy ${name}`,
  },
  sw: {
    gone: "Haipo tena dukani",
    dropped: "Bei imeshuka hadi",
    alertBelow: "arifa chini ya KES",
    outOfStock: " · imeisha",
    alertLabel: "Nijulishe ikishuka chini ya (KES)",
    setAlert: "Weka arifa",
    changeAlert: "Badilisha arifa",
    alertMe: "Nijulishe bei ikishuka",
    stopAlert: "Sitisha arifa",
    remove: "Ondoa",
    buy: (name: string) => `Nunua ${name}`,
  },
});

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** One saved item (A3.11): price now, a price alert, remove. */
export function SavedRow({ id, name, href, price, savedPrice, alertBelow, available, mock, cart, icon }: { id: string; name: string; href: string | null; price: number | null; savedPrice: number | null; alertBelow: number | null; available: boolean; mock: boolean; cart: ReactNode; icon: ReactNode }) {
  const t = T[useLang()];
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
          <span className="t-small t-muted">{t.gone}</span>
        ) : dropped ? (
          <span className="t-small t-success">
            {t.dropped} {KES.format(price)} <s className="t-muted">{KES.format(savedPrice!)}</s>
          </span>
        ) : alertBelow ? (
          <span className="t-small t-muted">
            KES {KES.format(price)} · {t.alertBelow} {KES.format(alertBelow)}
          </span>
        ) : (
          <span className="t-small t-muted">KES {KES.format(price)}{available ? "" : t.outOfStock}</span>
        )}
        {editing ? (
          <span className="saved-alert">
            <label className="visually-hidden" htmlFor={`alert-${id}`}>
              {t.alertLabel}
            </label>
            <input id={`alert-${id}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} aria-busy={busy} onClick={() => start(async () => { const r = await setAlertAction(id, amount); setMsg(r); if (r.ok) setEditing(false); })}>
              {t.setAlert}
            </button>
          </span>
        ) : (
          <span className="saved-links">
            {price !== null ? (
              <button type="button" className="link-btn" onClick={() => setEditing(true)}>
                {alertBelow ? t.changeAlert : t.alertMe}
              </button>
            ) : null}
            {alertBelow ? (
              <button type="button" className="link-btn" disabled={busy} aria-busy={busy} onClick={() => start(async () => setMsg(await setAlertAction(id, "")))}>
                {t.stopAlert}
              </button>
            ) : null}
            <button type="button" className="link-btn" disabled={busy} aria-busy={busy} onClick={() => start(async () => { await toggleSavedAction(id); })}>
              {t.remove}
            </button>
            {mock && price !== null ? (
              <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockDropPriceAction(id))}>
                Test: ERP drops price 15%
              </button>
            ) : null}
          </span>
        )}
        {msg?.error ? <span className="t-small" style={{ color: "var(--error)" }}>{msg.error}</span> : msg?.ok ? <span className="t-small t-success">{msg.ok}</span> : null}
      </span>
      {dropped && available && href ? (
        <Link href={href} className="save-heart saved-cart" aria-label={t.buy(name)}>
          {cart}
        </Link>
      ) : null}
    </li>
  );
}
