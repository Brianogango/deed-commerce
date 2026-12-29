"use client";

import { useState, useTransition } from "react";

import { mockTradeInAction, respondAction } from "@/app/[lang]/trade-in/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: { credit: (a: string) => `Store credit · KES ${a}`, creditNote: "+10% · applies to your next order", mpesa: (a: string) => `M-Pesa · KES ${a}`, mpesaNote: "Paid to your number", accepting: "Accepting…", accept: "Accept offer", decline: "Decline and collect my device ›" },
  sw: { credit: (a: string) => `Salio la duka · KES ${a}`, creditNote: "+10% · linatumika kwenye oda yako ijayo", mpesa: (a: string) => `M-Pesa · KES ${a}`, mpesaNote: "Inalipwa kwa namba yako", accepting: "Inakubali…", accept: "Kubali bei", decline: "Kataa na uchukue kifaa changu ›" },
});

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

export function OfferChoice({ id, offer, credit }: { id: string; offer: number; credit: number }) {
  const t = T[useLang()];
  const [settlement, setSettlement] = useState<"store_credit" | "mpesa">("store_credit");
  const [busy, start] = useTransition();
  return (
    <div className="stack-3">
      <div className="option-cards">
        <label className="option-card">
          <input type="radio" checked={settlement === "store_credit"} onChange={() => setSettlement("store_credit")} />
          <span className="option-text">
            <strong>{t.credit(KES.format(credit))}</strong>
            <span className="t-muted">{t.creditNote}</span>
          </span>
        </label>
        <label className="option-card">
          <input type="radio" checked={settlement === "mpesa"} onChange={() => setSettlement("mpesa")} />
          <span className="option-text">
            <strong>{t.mpesa(KES.format(offer))}</strong>
            <span className="t-muted">{t.mpesaNote}</span>
          </span>
        </label>
      </div>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy} aria-busy={busy} onClick={() => start(() => respondAction(id, true, settlement))}>
        {busy ? t.accepting : t.accept}
      </button>
      <button type="button" className="text-link link-plain" disabled={busy} aria-busy={busy} onClick={() => start(() => respondAction(id, false, settlement))}>
        {t.decline}
      </button>
    </div>
  );
}

export function MockTradeIn({ id, label }: { id: string; label: string }) {
  const [busy, start] = useTransition();
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: play the ERP technician (mock)</strong>
      <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => mockTradeInAction(id))}>
        {busy ? "Working…" : label}
      </button>
    </div>
  );
}
