"use client";

import { type ReactNode, useState, useTransition } from "react";

import { sendLinkAction } from "@/app/[lang]/xpress/app/agent-actions";

interface Item {
  id: string;
  name: string;
  specs: string;
  price: number;
  reference?: number;
  commission: number;
  group: string;
  maxQty: number;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/**
 * Sell (A5.3): the Deed catalogue with the agent's commission on each item,
 * a cart, then a payment link by SMS. The customer pays Deed, never the agent.
 */
export function SellBuilder({ items, groups, pointName, icons }: { items: Item[]; groups: string[]; pointName: string; icons: { item: ReactNode; wallet: ReactNode; shield: ReactNode; back: ReactNode } }) {
  const [group, setGroup] = useState(groups[0] ?? "");
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [step, setStep] = useState<"pick" | "send">("pick");
  const [phone, setPhone] = useState("");
  const [busy, start] = useTransition();
  const [result, setResult] = useState<{ ok?: string; error?: string } | null>(null);

  const shown = items.filter((i) => (q ? `${i.name} ${i.specs}`.toLowerCase().includes(q.toLowerCase()) : i.group === group));
  const lines = items.filter((i) => cart[i.id]).map((i) => ({ ...i, quantity: cart[i.id]! }));
  const total = lines.reduce((n, l) => n + l.price * l.quantity, 0);
  const commission = Math.round(total * 0.015);
  const toggle = (i: Item) => setCart((c) => (c[i.id] ? Object.fromEntries(Object.entries(c).filter(([k]) => k !== i.id)) : { ...c, [i.id]: 1 }));

  if (result?.ok) {
    return (
      <div className="card stack-3" style={{ padding: 22 }} role="status">
        <h1 className="t-h2">Link sent</h1>
        <p className="t-body2">{result.ok}</p>
        <button type="button" className="btn btn-outline btn-block" onClick={() => { setCart({}); setPhone(""); setResult(null); setStep("pick"); }}>
          Sell something else
        </button>
      </div>
    );
  }

  if (step === "send") {
    return (
      <div className="sell-send stack-3">
        <button type="button" className="text-link link-plain" onClick={() => setStep("pick")}>
          {icons.back} Back to the catalogue
        </button>
        <h1 className="t-h2">Send to customer</h1>
        <ul className="sell-list card">
          {lines.map((l) => (
            <li key={l.id}>
              <span className="sell-thumb" aria-hidden="true">
                {icons.item}
              </span>
              <span>
                <strong>{l.name}</strong>
                <span className="t-small t-muted">{l.specs}</span>
              </span>
              <span className="price">{KES.format(l.price * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="card sell-row">
          <span>Collect here · {pointName}</span>
          <strong>Free</strong>
        </div>
        <div className="field">
          <label htmlFor="cust-phone">Customer&apos;s phone</label>
          <input id="cust-phone" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07•• ••• •••" />
        </div>
        <p className="notice notice-info">
          {icons.wallet}
          <span>
            Your commission on this sale: <strong>KES {KES.format(commission)}</strong> (1.5%).
          </span>
        </p>
        <p className="notice notice-warning">
          {icons.shield}
          <span>The customer pays Deed directly by M-Pesa or card. Never take cash or M-Pesa to your own number for Deed goods.</span>
        </p>
        {result?.error ? (
          <p className="notice notice-error" role="alert">
            {result.error}
          </p>
        ) : null}
        <button
          type="button"
          className="btn btn-primary btn-lg btn-block"
          disabled={busy || phone.replace(/\D/g, "").length < 9} aria-busy={busy}
          onClick={() => start(async () => setResult(await sendLinkAction(lines.map((l) => ({ productId: l.id, quantity: l.quantity })), phone)))}
        >
          {busy ? "Sending…" : `Send payment link by SMS · KES ${KES.format(total)}`}
        </button>
      </div>
    );
  }

  return (
    <div className="sell">
      <h1 className="t-h2" style={{ marginBottom: 12 }}>
        Sell
      </h1>
      <label className="search-field">
        <span className="visually-hidden">Search the catalogue</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or type a code" />
      </label>
      <div className="chips" style={{ margin: "12px 0" }}>
        {groups.map((g) => (
          <button key={g} type="button" className={`chip chip-sm${!q && group === g ? " is-selected" : ""}`} onClick={() => { setGroup(g); setQ(""); }}>
            {g}
          </button>
        ))}
      </div>
      <ul className="sell-list card">
        {shown.map((i) => (
          <li key={i.id}>
            <span className="sell-thumb" aria-hidden="true">
              {icons.item}
            </span>
            <span>
              <strong>{i.name}</strong>
              <span className="t-small t-muted">{[i.specs, i.reference ? `−${Math.round(((i.reference - i.price) / i.reference) * 100)}%` : null].filter(Boolean).join(" · ")}</span>
              <span className="t-small t-success">You earn KES {KES.format(i.commission)}</span>
            </span>
            <span className="sell-end">
              <span className="price">{KES.format(i.price)}</span>
              <button type="button" className={`btn btn-sm ${cart[i.id] ? "btn-secondary" : "btn-outline"}`} aria-pressed={Boolean(cart[i.id])} onClick={() => toggle(i)}>
                {cart[i.id] ? "Added" : "Add"}
              </button>
            </span>
          </li>
        ))}
        {!shown.length ? <li className="t-body2">Nothing matches.</li> : null}
      </ul>
      {lines.length ? (
        <div className="sell-bar">
          <span>
            <strong>
              {lines.length} {lines.length === 1 ? "item" : "items"} · KES {KES.format(total)}
            </strong>
            <span className="t-small">You earn KES {KES.format(commission)}</span>
          </span>
          <button type="button" className="btn btn-primary" onClick={() => setStep("send")}>
            Send to customer
          </button>
        </div>
      ) : null}
    </div>
  );
}
