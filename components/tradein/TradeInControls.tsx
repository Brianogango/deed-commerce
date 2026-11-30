"use client";

import { useState, useTransition } from "react";

import { mockTradeInAction, respondAction } from "@/app/[lang]/trade-in/actions";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

export function OfferChoice({ id, offer, credit }: { id: string; offer: number; credit: number }) {
  const [settlement, setSettlement] = useState<"store_credit" | "mpesa">("store_credit");
  const [busy, start] = useTransition();
  return (
    <div className="stack-3">
      <div className="option-cards">
        <label className="option-card">
          <input type="radio" checked={settlement === "store_credit"} onChange={() => setSettlement("store_credit")} />
          <span className="option-text">
            <strong>Store credit · KES {KES.format(credit)}</strong>
            <span className="t-muted">+10% · applies to your next order</span>
          </span>
        </label>
        <label className="option-card">
          <input type="radio" checked={settlement === "mpesa"} onChange={() => setSettlement("mpesa")} />
          <span className="option-text">
            <strong>M-Pesa · KES {KES.format(offer)}</strong>
            <span className="t-muted">Paid to your number</span>
          </span>
        </label>
      </div>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy} onClick={() => start(() => respondAction(id, true, settlement))}>
        {busy ? "Accepting…" : "Accept offer"}
      </button>
      <button type="button" className="text-link link-plain" disabled={busy} onClick={() => start(() => respondAction(id, false, settlement))}>
        Decline and collect my device ›
      </button>
    </div>
  );
}

export function MockTradeIn({ id, label }: { id: string; label: string }) {
  const [busy, start] = useTransition();
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: play the ERP technician (mock)</strong>
      <button type="button" className="chip chip-sm" disabled={busy} onClick={() => start(() => mockTradeInAction(id))}>
        {busy ? "Working…" : label}
      </button>
    </div>
  );
}
