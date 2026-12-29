"use client";

import { type ReactNode, useActionState, useMemo, useState } from "react";

import { type ReturnFormState, submitReturn } from "@/app/[lang]/account/returns/actions";
import { useLang } from "@/components/LangProvider";
import { REASONS, REASONS_SW, type Resolution, type ReturnReason } from "@/lib/return-rules";
import { texts } from "@/lib/i18n/texts";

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

const T = texts({
  en: {
    what: "What are you returning?",
    howMany: (name: string) => `How many of ${name}`,
    wrong: "What's wrong?",
    like: "What would you like?",
    refund: "Refund",
    toMpesa: (a: string) => `KES ${a} to M-Pesa`,
    yourMpesa: "To your M-Pesa",
    toCard: (a: string) => `KES ${a} to your card`,
    yourCard: "To your card",
    replace: "Replace",
    swap: "Swap from stock",
    exchange: "Exchange",
    different: "For a different model",
    photos: "Photos of the fault",
    photoHint: "show the damage or the error on screen",
    note: "Anything we should know? (optional)",
    notePhFault: "What happens when you use it?",
    notePh: "For example: the box is still sealed.",
    mpesaRefund: (to: string) => `Refunds go to ${to}, the number you paid with, within one business day of approval. `,
    cardRefund: (to: string) => `Refunds go back to ${to} through our payment provider once approved; your bank may take a few days to show it. `,
    damaged: "Damaged items are checked when they arrive. If it was damaged in use, we offer a repair instead.",
    sending: "Sending…",
    send: "Send request",
    pickFirst: "Choose what you're returning first.",
    faultOnly: "This item was ordered in from a supplier for you, so it can be returned only if it arrived damaged or doesn't work.",
    unusedOnly: "Licences can be returned only unused and unactivated.",
    mixed: "These items have different return rules. Send one request for each.",
    needReason: "Choose what's wrong to send the request.",
    needPhoto: "Add at least one photo of the fault to send the request.",
  },
  sw: {
    what: "Unarudisha nini?",
    howMany: (name: string) => `Ngapi za ${name}`,
    wrong: "Tatizo ni nini?",
    like: "Ungependa nini?",
    refund: "Kurejeshewa pesa",
    toMpesa: (a: string) => `KES ${a} kwa M-Pesa`,
    yourMpesa: "Kwa M-Pesa yako",
    toCard: (a: string) => `KES ${a} kwa kadi yako`,
    yourCard: "Kwa kadi yako",
    replace: "Kubadilishiwa",
    swap: "Kingine kutoka stoo",
    exchange: "Kubadilisha",
    different: "Kwa modeli tofauti",
    photos: "Picha za hitilafu",
    photoHint: "onyesha uharibifu au hitilafu kwenye skrini",
    note: "Kuna jambo tunalopaswa kujua? (si lazima)",
    notePhFault: "Nini hutokea unapoitumia?",
    notePh: "Kwa mfano: boksi bado limefungwa.",
    mpesaRefund: (to: string) => `Pesa hurejeshwa kwa ${to}, namba uliyolipia, ndani ya siku moja ya kazi baada ya kuidhinishwa. `,
    cardRefund: (to: string) => `Pesa hurejeshwa kwa ${to} kupitia mtoa huduma wetu wa malipo baada ya kuidhinishwa; benki yako inaweza kuchukua siku chache kuonyesha. `,
    damaged: "Bidhaa zilizoharibika hukaguliwa zikifika. Ikiwa iliharibika ikitumika, tunatoa matengenezo badala yake.",
    sending: "Inatuma…",
    send: "Tuma ombi",
    pickFirst: "Chagua kwanza unachorudisha.",
    faultOnly: "Bidhaa hii iliagizwa kwa ajili yako kutoka kwa msambazaji, kwa hiyo inarudishwa tu ikiwa ilifika imeharibika au haifanyi kazi.",
    unusedOnly: "Leseni zinarudishwa tu zikiwa hazijatumika wala kuwashwa.",
    mixed: "Bidhaa hizi zina kanuni tofauti za kurudisha. Tuma ombi moja kwa kila bidhaa.",
    needReason: "Chagua tatizo ni nini ili kutuma ombi.",
    needPhoto: "Ongeza angalau picha moja ya hitilafu ili kutuma ombi.",
  },
});

/** Ask for a return in under a minute (A3.3). Conditions and outcomes are the ERP's own. */
export function ReturnForm({ order, lines, refundTo, icon, exchangeHref }: { order: string; lines: Line[]; refundTo: string; icon: ReactNode; exchangeHref?: string }) {
  const lang = useLang();
  const t = T[lang];
  const reasons = lang === "sw" ? REASONS_SW : REASONS;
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
  // Why some reasons are greyed out, and what is still missing before the request can go: a dead control with no reason reads as broken.
  const reasonNote = !chosen.length ? t.pickFirst : !allowed.length ? t.mixed : !allowed.includes("unwanted") ? t.faultOnly : allowed.length === 1 ? t.unusedOnly : null;
  const missing = !chosen.length ? t.pickFirst : !reason ? t.needReason : fault && photos < 1 ? t.needPhoto : null;

  return (
    <form action={action} className="stack-4" noValidate>
      <input type="hidden" name="order" value={order} />
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}

      <fieldset className="return-items">
        <legend className="t-h3">{t.what}</legend>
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
              <select name={`qty_${l.id}`} aria-label={t.howMany(l.name)} defaultValue={1}>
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
          {t.wrong}
        </legend>
        <div className="segments" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          {(Object.keys(REASONS) as ReturnReason[]).map((r) => (
            <label key={r} className="segment">
              <input type="radio" name="reason" value={r} checked={reason === r} disabled={!allowed.includes(r)} onChange={() => setReason(r)} />
              <span className="segment-label">{reasons[r].label}</span>
              <span className="segment-delta">{reasons[r].hint}</span>
            </label>
          ))}
        </div>
        {reasonNote ? (
          <p className="t-small t-muted" style={{ marginTop: 8 }}>
            {reasonNote}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="segmented">
        <legend className="t-h3" style={{ marginBottom: 10 }}>
          {t.like}
        </legend>
        <div className="segments" style={{ gridTemplateColumns: `repeat(${exchangeHref ? 3 : 2}, minmax(0, 1fr))` }}>
          <label className="segment">
            <input type="radio" name="resolution" value="refund" checked={resolution === "refund"} onChange={() => setResolution("refund")} />
            <span className="segment-label">{t.refund}</span>
            <span className="segment-delta">{refundTo.startsWith("M-Pesa") ? (amount ? t.toMpesa(KES.format(amount)) : t.yourMpesa) : amount ? t.toCard(KES.format(amount)) : t.yourCard}</span>
          </label>
          <label className="segment">
            <input type="radio" name="resolution" value="replace" checked={resolution === "replace"} onChange={() => setResolution("replace")} />
            <span className="segment-label">{t.replace}</span>
            <span className="segment-delta">{t.swap}</span>
          </label>
          {exchangeHref ? (
            // A3.3: choosing Exchange opens the exchange flow (A3.12) instead.
            <a className="segment" href={exchangeHref} style={{ color: "var(--ink)", textDecoration: "none" }}>
              <span className="segment-label">{t.exchange}</span>
              <span className="segment-delta">{t.different}</span>
            </a>
          ) : null}
        </div>
      </fieldset>

      {fault ? (
        <div className="field">
          <span style={{ fontWeight: 700, fontSize: 14 }}>{t.photos}</span>
          <PhotoPicker name="photo" purpose="return" min={1} max={4} hint={t.photoHint} onCount={setPhotos} />
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="note">{t.note}</label>
        <textarea id="note" name="note" placeholder={fault ? t.notePhFault : t.notePh} />
      </div>

      <p className="t-small t-muted">
        {resolution === "refund"
          ? refundTo.startsWith("M-Pesa")
            ? t.mpesaRefund(refundTo)
            : t.cardRefund(refundTo)
          : ""}
        {t.damaged}
      </p>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending || Boolean(missing)} aria-busy={pending} aria-describedby={missing ? "return-missing" : undefined}>
        {pending ? t.sending : t.send}
      </button>
      {missing && !pending ? (
        <p className="t-small t-muted" id="return-missing" role="status" style={{ textAlign: "center" }}>
          {missing}
        </p>
      ) : null}
    </form>
  );
}
