"use client";

import { type ReactNode, useActionState, useMemo, useState } from "react";

import { type ReturnFormState, submitReturn } from "@/app/[lang]/account/returns/actions";
import { REASONS, type Resolution, type ReturnReason } from "@/lib/return-rules";

import { PhotoPicker } from "./PhotoPicker";

interface Line {
  id: string;
  name: string;
  detail: string;
  maxQty: number;
  eligible: boolean;
  why?: string;
  reasons: ReturnReason[];
  newItem: boolean;
  unitPrice: number;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** Ask for a return in under a minute (A3.3). Conditions and outcomes are the ERP's own. */
export function ReturnForm({ order, lines, refundTo, icon, exchangeHref }: { order: string; lines: Line[]; refundTo: string; icon: ReactNode; exchangeHref?: string }) {
  const [state, action, pending] = useActionState<ReturnFormState, FormData>(submitReturn, {});
  const eligible = lines.filter((l) => l.eligible);
  const [picked, setPicked] = useState<string[]>(eligible.length === 1 ? [eligible[0]!.id] : []);
  const [reason, setReason] = useState<ReturnReason | null>(null);
  const [resolution, setResolution] = useState<Resolution>("refund");
  const [photos, setPhotos] = useState(0);
  const fault = reason === "damaged" || reason === "defective";
  const chosen = lines.filter((l) => picked.includes(l.id));
  const allowed = useMemo(() => (chosen.length ? (["damaged", "defective", "unwanted"] as ReturnReason[]).filter((r) => chosen.every((l) => l.reasons.includes(r))) : []), [chosen]);
  const amount = chosen.reduce((n, l) => n + l.unitPrice, 0);

  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="order" value={order} />
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}

      <fieldset className="return-items">
        <legend className="t-h3">What are you returning?</legend>
        {lines.map((l) => (
          <label key={l.id} className={`option-card${l.eligible ? "" : " is-disabled"}`}>
            <input
              type="checkbox"
              name="item"
              value={l.id}
              disabled={!l.eligible}
              checked={picked.includes(l.id)}
              onChange={(e) => setPicked((p) => (e.target.checked ? [...p, l.id] : p.filter((x) => x !== l.id)))}
            />
            <span className="mini-well" aria-hidden="true" style={{ display: "grid", placeItems: "center" }}>
              {icon}
            </span>
            <span className="option-text">
              <strong>{l.name}</strong>
              <span className="t-muted">{l.eligible ? l.detail : l.why}</span>
            </span>
            {l.maxQty > 1 && l.eligible ? (
              <select name={`qty_${l.id}`} aria-label={`How many of ${l.name}`} defaultValue={1}>
                {Array.from({ length: l.maxQty }, (_, i) => (
                  <option key={i + 1}>{i + 1}</option>
                ))}
              </select>
            ) : null}
          </label>
        ))}
      </fieldset>

      <fieldset className="segmented">
        <legend className="t-h3" style={{ marginBottom: 10 }}>
          What&apos;s wrong?
        </legend>
        <div className="segments" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          {(Object.keys(REASONS) as ReturnReason[]).map((r) => (
            <label key={r} className="segment">
              <input type="radio" name="reason" value={r} checked={reason === r} disabled={!allowed.includes(r)} onChange={() => setReason(r)} />
              <span className="segment-label">{REASONS[r].label}</span>
              <span className="segment-delta">{REASONS[r].hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="segmented">
        <legend className="t-h3" style={{ marginBottom: 10 }}>
          What would you like?
        </legend>
        <div className="segments" style={{ gridTemplateColumns: `repeat(${exchangeHref ? 3 : 2}, minmax(0, 1fr))` }}>
          <label className="segment">
            <input type="radio" name="resolution" value="refund" checked={resolution === "refund"} onChange={() => setResolution("refund")} />
            <span className="segment-label">Refund</span>
            <span className="segment-delta">{refundTo.startsWith("M-Pesa") ? (amount ? `KES ${KES.format(amount)} to M-Pesa` : "To your M-Pesa") : amount ? `KES ${KES.format(amount)} to your card` : "To your card"}</span>
          </label>
          <label className="segment">
            <input type="radio" name="resolution" value="replace" checked={resolution === "replace"} onChange={() => setResolution("replace")} />
            <span className="segment-label">Replace</span>
            <span className="segment-delta">Swap from stock</span>
          </label>
          {exchangeHref ? (
            // A3.3: choosing Exchange opens the exchange flow (A3.12) instead.
            <a className="segment" href={exchangeHref} style={{ color: "var(--ink)", textDecoration: "none" }}>
              <span className="segment-label">Exchange</span>
              <span className="segment-delta">For a different model</span>
            </a>
          ) : null}
        </div>
      </fieldset>

      {fault ? (
        <div className="field">
          <span style={{ fontWeight: 700, fontSize: 14 }}>Photos of the fault</span>
          <PhotoPicker name="photo" purpose="return" min={1} max={4} hint="show the damage or the error on screen" onCount={setPhotos} />
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="note">Anything we should know? (optional)</label>
        <textarea id="note" name="note" placeholder={fault ? "What happens when you use it?" : "For example: the box is still sealed."} />
      </div>

      <p className="t-small t-muted">
        {resolution === "refund"
          ? refundTo.startsWith("M-Pesa")
            ? `Refunds go to ${refundTo}, the number you paid with, within one business day of approval. `
            : `Refunds go back to ${refundTo} through our payment provider once approved; your bank may take a few days to show it. `
          : ""}
        Damaged items are checked when they arrive. If it was damaged in use, we offer a repair instead.
      </p>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending || !chosen.length || !reason || (fault && photos < 1)}>
        {pending ? "Sending…" : "Send request"}
      </button>
    </form>
  );
}
