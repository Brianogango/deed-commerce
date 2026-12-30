"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";

import { type ActionState, createRequestAction, previewRoute, rfqAction } from "@/app/b/portal-actions";
import { linesVat } from "@/lib/business/vat";

interface Item {
  productId: string;
  name: string;
  category: string;
  price: number;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/**
 * New purchase request (A4.2): pick from Deed's store at its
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

export function RequestBuilder({ catalogue, costCentres, addresses, quotation, vatInvoices = false }: { catalogue: Item[]; costCentres: { code: string; label: string }[]; addresses: string[]; quotation?: AcceptingQuotation; vatInvoices?: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createRequestAction, {});
  // Something that isn't listed (the free-text form), and a quotation for the items picked (the two buttons under the total).
  const [rfq, rfqSubmit, rfqPending] = useActionState<ActionState, FormData>(rfqAction, {});
  const [quote, quoteSubmit, quotePending] = useActionState<ActionState, FormData>(rfqAction, {});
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
  const items = lines.reduce((n, l) => n + l.price * l.quantity, 0);
  // Same rounding as the server (lib/business/vat.ts), so the total shown is the total approved.
  const vat = !quotation && vatInvoices ? linesVat(lines.map((l) => ({ unitPrice: l.price, quantity: l.quantity }))) : 0;
  const total = quotation ? quotation.total : items + vat;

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
          <p className="t-small t-muted">Deed quotation · valid to {new Date(quotation.validTo).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" })}</p>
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
            {preview?.own ? "Accepting turns this quotation into your order at these prices." : "Accepting goes through your approval rules first. Once the last approver agrees, Deed turns this quotation into your order at these prices."}
          </p>
        </div>
      ) : (
      <div className="card req-catalogue">
        <label className="search-field">
          <span className="visually-hidden">Search Deed&apos;s store</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Deed's store" />
        </label>
        <div className="chips" style={{ margin: "12px 0" }}>
          {categories.map((c) => (
            <button key={c} type="button" className={`chip chip-sm${!q && cat === c ? " is-selected" : ""}`} onClick={() => { setCat(c); setQ(""); }}>
              {c}
            </button>
          ))}
        </div>
        <button type="button" className="text-link link-plain" style={{ marginBottom: 12 }} aria-expanded={showRfq} onClick={() => setShowRfq((v) => !v)}>
          Need something not listed? Ask Deed for a quotation ›
        </button>
        {showRfq ? (
          <form action={rfqSubmit} className="stack-3" style={{ margin: "0 0 16px" }}>
            <div className="field">
              <label htmlFor="rfq">What do you need?</label>
              <textarea id="rfq" name="text" placeholder="e.g. 40 rugged tablets for field staff, 4G, 2-year warranty" />
            </div>
            <div className="field">
              <label htmlFor="rfqDeliverTo">Deliver to</label>
              <input id="rfqDeliverTo" name="deliverTo" list="addresses" value={deliverTo} onChange={(e) => setDeliverTo(e.target.value)} placeholder="e.g. Head office, Upper Hill · 4th floor" />
            </div>
            <div className="field">
              <label htmlFor="rfqNeededBy">Needed by (optional)</label>
              <input id="rfqNeededBy" name="neededBy" type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
            </div>
            <p className="t-small t-muted" style={{ margin: 0 }}>
              Deed sales get your name, email and phone with the request, so they can ask questions before they price it.
            </p>
            {rfq.error ? <p className="error" style={{ color: "var(--error)" }}>{rfq.error}</p> : null}
            {rfq.ok ? <p className="notice notice-success">{rfq.ok}</p> : null}
            <button type="submit" className="btn btn-outline" disabled={rfqPending} aria-busy={rfqPending}>
              {rfqPending ? "Sending…" : "Send to Deed sales"}
            </button>
          </form>
        ) : null}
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
            {shown.map((c) => (
              <tr key={c.productId}>
                <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                  {c.name}
                </th>
                <td>{KES.format(c.price)}</td>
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
                <td>{qty[c.productId] ? KES.format(qty[c.productId]! * c.price) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length ? <p className="t-body2" style={{ marginTop: 12 }}>{q ? `Nothing in the store matches “${q}”. Use “Need something not listed?” above.` : "Nothing in this category right now."}</p> : null}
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
        {vat > 0 ? (
          <p className="t-small t-muted" style={{ display: "flex", justifyContent: "space-between", margin: 0 }}>
            <span>Items KES {KES.format(items)}</span>
            <span>VAT 16% KES {KES.format(vat)}</span>
          </p>
        ) : null}
        <div className="req-total">
          <span className="t-small t-muted">{quotation ? "Quoted total" : vat > 0 ? "Total incl. VAT" : "Total excl. VAT"}</span>
          <span className="price" style={{ fontSize: 26 }}>
            KES {KES.format(total)}
          </span>
        </div>
        {preview?.unassigned.length ? (
          <p className="notice notice-warning" role="status">
            <span>{[...new Set(preview.unassigned)].join(" ")}</span>
          </p>
        ) : preview ? (
          <p className={`notice ${preview.unassigned.length ? "notice-warning" : preview.creditWithin ? "notice-info" : "notice-warning"}`}>
            <span>
              {preview.upfront ? "Paid upfront: after the final approval Deed sends a proforma to pay by M-Pesa or bank" : preview.creditWithin ? "✓ Within credit" : preview.creditHold === "overdue" ? "An invoice is past its due date, so Deed's finance team confirms this order first" : `Over available credit by KES ${KES.format(preview.shortfall)}; Deed will confirm`}
              {preview.own ? " · you're the company's only approver, so this is approved and ordered as soon as you submit" : ` · approval by ${preview.summary}`}
            </span>
          </p>
        ) : null}
        <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending || total <= 0 || Boolean(preview?.unassigned.length)} aria-busy={pending}>
          {pending ? "Submitting…" : preview?.own ? (quotation ? "Accept and place the order" : "Approve and place the order") : quotation ? "Accept and send for approval" : "Submit for approval"}
        </button>
        {/* Listed items need no quotation to order. These two are for a company that wants the paper, or a better price. */}
        {!quotation && lines.length ? (
          <div className="stack-3" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
            <p className="t-small t-muted" style={{ margin: 0 }}>
              Not ordering yet?
            </p>
            <div className="field">
              <button type="submit" name="quote" value="list" formAction={quoteSubmit} className="btn btn-outline btn-block" disabled={quotePending || pending} aria-busy={quotePending}>
                Get a quotation for these items
              </button>
              <span className="hint">At these prices, ready at once and valid for 7 days. For your LPO or your records.</span>
            </div>
            <div className="field">
              <button type="submit" name="quote" value="better_price" formAction={quoteSubmit} className="btn btn-outline btn-block" disabled={quotePending || pending} aria-busy={quotePending}>
                Ask for a better price
              </button>
              <span className="hint">Deed sales look at these quantities and reply with a quotation. Put anything they should know under Reason.</span>
            </div>
            {quote.error ? (
              <p className="notice notice-error" role="alert">
                {quote.error}
              </p>
            ) : null}
            {quote.ok ? (
              <p className="notice notice-success" role="status">
                <span>
                  {quote.ok} <Link href="/b/quotations">Open Quotations ›</Link>
                </span>
              </p>
            ) : null}
          </div>
        ) : null}
      </form>
    </div>
  );
}
