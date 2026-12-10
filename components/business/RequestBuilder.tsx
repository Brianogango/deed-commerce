"use client";

import { useActionState, useEffect, useMemo, useState } from "react";

import { type ActionState, createRequestAction, previewRoute, rfqAction } from "@/app/b/portal-actions";

interface Item {
  productId: string;
  name: string;
  category: string;
  contractPrice: number;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/**
 * New purchase request (A4.2): pick from the company catalogue at contract
 * prices, add cost centre and delivery. The approval route and credit check
 * are shown before submitting.
 */
export interface AcceptingQuotation {
  number: string;
  forText: string;
  validTo: string;
  total: number;
  lines: { name: string; quantity: number; unitPrice: number }[];
}

export function RequestBuilder({ catalogue, costCentres, addresses, quotation }: { catalogue: Item[]; costCentres: { code: string; label: string }[]; addresses: string[]; quotation?: AcceptingQuotation }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createRequestAction, {});
  const [rfq, rfqSubmit, rfqPending] = useActionState<ActionState, FormData>(rfqAction, {});
  const categories = [...new Set(catalogue.map((c) => c.category))];
  const [cat, setCat] = useState(categories[0] ?? "");
  const [q, setQ] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [costCentre, setCostCentre] = useState(costCentres[0]?.code ?? "");
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewRoute>>>(null);
  const [showRfq, setShowRfq] = useState(false);
  // Controlled so a refused submit doesn't clear what the requester typed.
  const [neededBy, setNeededBy] = useState("");
  const [deliverTo, setDeliverTo] = useState(addresses[0] ?? "");
  const [reason, setReason] = useState(quotation ? `Accepting Deed quotation ${quotation.number}` : "");

  const shown = catalogue.filter((c) => (q ? c.name.toLowerCase().includes(q.toLowerCase()) : c.category === cat));
  const lines = useMemo(() => catalogue.filter((c) => (qty[c.productId] ?? 0) > 0).map((c) => ({ ...c, quantity: qty[c.productId]! })), [catalogue, qty]);
  const total = quotation ? quotation.total : lines.reduce((n, l) => n + l.contractPrice * l.quantity, 0);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const p = total > 0 ? await previewRoute(total, costCentre) : null;
      if (alive) setPreview(p);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [total, costCentre, quotation]);

  return (
    <div className="req-builder">
      {quotation ? (
        <div className="card req-catalogue">
          <p className="t-small t-muted">Deed quotation · valid to {new Date(quotation.validTo).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
          <h2 className="t-h3" style={{ margin: "4px 0 12px" }}>
            {quotation.number}: {quotation.forText}
          </h2>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Price</th>
                <th scope="col">Qty</th>
                <th scope="col">Line</th>
              </tr>
            </thead>
            <tbody>
              {quotation.lines.map((l, i) => (
                <tr key={i}>
                  <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                    {l.name}
                  </th>
                  <td>{KES.format(l.unitPrice)}</td>
                  <td>{l.quantity}</td>
                  <td>{KES.format(l.unitPrice * l.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-small t-muted" style={{ marginTop: 12 }}>
            Accepting goes through your approval rules first. Once the last approver agrees, Deed turns this quotation into your order at these prices.
          </p>
        </div>
      ) : (
      <div className="card req-catalogue">
        <label className="search-field">
          <span className="visually-hidden">Search your catalogue</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your catalogue · contract prices" />
        </label>
        <div className="chips" style={{ margin: "12px 0" }}>
          {categories.map((c) => (
            <button key={c} type="button" className={`chip chip-sm${!q && cat === c ? " is-selected" : ""}`} onClick={() => { setCat(c); setQ(""); }}>
              {c}
            </button>
          ))}
        </div>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Contract price</th>
              <th scope="col">Qty</th>
              <th scope="col">Line</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.productId}>
                <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                  {c.name}
                </th>
                <td>{KES.format(c.contractPrice)}</td>
                <td>
                  <input
                    className="qty-input"
                    inputMode="numeric"
                    aria-label={`Quantity of ${c.name}`}
                    value={qty[c.productId] ?? ""}
                    placeholder="0"
                    onChange={(e) => setQty((x) => ({ ...x, [c.productId]: Math.min(500, Number(e.target.value.replace(/\D/g, "")) || 0) }))}
                  />
                </td>
                <td>{qty[c.productId] ? KES.format(qty[c.productId]! * c.contractPrice) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="text-link link-plain" style={{ marginTop: 12 }} onClick={() => setShowRfq((v) => !v)}>
          Ask for something not in the catalogue ›
        </button>
        {showRfq ? (
          <form action={rfqSubmit} className="stack-3" style={{ marginTop: 10 }}>
            <div className="field">
              <label htmlFor="rfq">What do you need?</label>
              <textarea id="rfq" name="text" placeholder="e.g. 40 rugged tablets for field staff, 4G, 2-year warranty" />
            </div>
            {rfq.error ? <p className="error" style={{ color: "var(--error)" }}>{rfq.error}</p> : null}
            {rfq.ok ? <p className="notice notice-success">{rfq.ok}</p> : null}
            <button type="submit" className="btn btn-outline" disabled={rfqPending}>
              {rfqPending ? "Sending…" : "Send to Deed sales"}
            </button>
          </form>
        ) : null}
      </div>
      )}

      <form action={action} className="card req-details stack-3">
        {quotation ? <input type="hidden" name="quotationNumber" value={quotation.number} /> : null}
        <input type="hidden" name="lines" value={JSON.stringify(lines.map((l) => ({ productId: l.productId, quantity: l.quantity })))} />
        {state.error ? (
          <p className="notice notice-error" role="alert">
            {state.error}
          </p>
        ) : null}
        <div className="field">
          <label htmlFor="costCentre">Cost centre</label>
          <select id="costCentre" name="costCentre" value={costCentre} onChange={(e) => setCostCentre(e.target.value)}>
            {costCentres.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="neededBy">Needed by</label>
          <input id="neededBy" name="neededBy" type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="deliverTo">Deliver to</label>
          <input id="deliverTo" name="deliverTo" list="addresses" value={deliverTo} onChange={(e) => setDeliverTo(e.target.value)} placeholder="e.g. Head office, Upper Hill · 4th floor" />
          <datalist id="addresses">
            {addresses.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="reason">Reason</label>
          <input id="reason" name="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. New finance analysts starting 1 Dec" />
        </div>
        <div className="req-total">
          <span className="t-small t-muted">Total incl. VAT</span>
          <span className="price" style={{ fontSize: 26 }}>
            KES {KES.format(total)}
          </span>
        </div>
        {preview ? (
          <p className={`notice ${preview.unassigned.length ? "notice-warning" : preview.creditWithin ? "notice-info" : "notice-warning"}`}>
            <span>
              {preview.upfront ? "Paid upfront: after the final approval Deed sends a proforma to pay by M-Pesa or bank" : preview.creditWithin ? "✓ Within credit" : `Over available credit by KES ${KES.format(preview.shortfall)}; Deed will confirm`}
              {preview.overBudget ? " · over the remaining budget, so Finance approves" : ""} · approval by {preview.summary}
            </span>
          </p>
        ) : null}
        <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending || total <= 0 || Boolean(preview?.unassigned.length)}>
          {pending ? "Submitting…" : quotation ? "Accept and send for approval" : "Submit for approval"}
        </button>
      </form>
    </div>
  );
}
