"use client";

import { useActionState, useState, useTransition } from "react";

import { type BookState, bookTradeInAction, lookupSerialAction, quoteAction } from "@/app/[lang]/trade-in/actions";
import type { Answers, Device, Quote, TradeInCondition } from "@/lib/erp/tradeins";

import { PhotoPicker } from "../PhotoPicker";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const CONDITIONS: { id: TradeInCondition; label: string; hint: string }[] = [
  { id: "good", label: "Good", hint: "Light wear" },
  { id: "fair", label: "Fair", hint: "Marks, worn keys" },
  { id: "poor", label: "Poor", hint: "Faults" },
];

/**
 * Trade-in (A1.15): serial lookup against Deed sales history (or brand and
 * model), condition questions matching the ERP's good / fair / poor, 2–4
 * photos, then an indicative offer settled as store credit or M-Pesa.
 */
export function TradeInFlow() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [serial, setSerial] = useState("");
  const [device, setDevice] = useState<Device | null>(null);
  const [manual, setManual] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({ condition: "fair", powersOn: true, charger: true });
  const [photoCount, setPhotoCount] = useState(0);
  const [offer, setOffer] = useState<Quote | null>(null);
  const [settlement, setSettlement] = useState<"store_credit" | "mpesa">("store_credit");
  const [busy, start] = useTransition();
  const [state, action, booking] = useActionState<BookState, FormData>(bookTradeInAction, {});
  const [m, setM] = useState<Device>({ brand: "Lenovo", model: "", processor: "Core i5", memory: "8 GB", storage: "256 GB" });

  const look = () =>
    start(async () => {
      const d = await lookupSerialAction(serial);
      if (d) {
        setDevice(d);
        setLookupMsg(null);
      } else {
        setDevice(null);
        setLookupMsg("We couldn't find that serial in Deed's sales. Pick the brand and model instead.");
        setManual(true);
      }
    });

  const toOffer = () =>
    start(async () => {
      const q = await quoteAction(device!, answers);
      setOffer(q);
      setStep(3);
    });

  return (
    <form action={action} className="stack-4">
      <input type="hidden" name="device" value={JSON.stringify(device ?? {})} />
      <input type="hidden" name="answers" value={JSON.stringify(answers)} />
      <input type="hidden" name="settlement" value={settlement} />
      <input type="hidden" name="serial" value={serial} />
      <ol className="mini-steps" aria-label="Steps">
        {["Device", "Condition", "Offer"].map((s, i) => (
          <li key={s} className={step > i + 1 ? "is-done" : step === i + 1 ? "is-now" : ""}>
            <span>{step > i + 1 ? "✓" : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}

      <div hidden={step !== 1} className="stack-4">
        <h2 className="t-h2">Bought it from Deed?</h2>
        <p className="t-small t-muted">Enter the serial and we fill in the model and specification from your purchase.</p>
        <div className="search-page-form" style={{ marginTop: 0 }}>
          <label className="search-field">
            <span className="visually-hidden">Serial number</span>
            <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Serial number, e.g. PF1A2K22" autoCapitalize="characters" />
          </label>
          <button type="button" className="btn btn-outline" onClick={look} disabled={busy || serial.trim().length < 5}>
            {busy ? "Looking…" : "Look up"}
          </button>
        </div>
        {device && !manual ? (
          <div className="card reserve-item">
            <span>
              <strong>
                {device.brand} {device.model}
              </strong>
              <span className="t-small t-muted">{[device.processor, device.memory, device.storage, device.soldByDeed].filter(Boolean).join(" · ")}</span>
            </span>
          </div>
        ) : null}
        {lookupMsg ? <p className="t-small" style={{ color: "var(--warning)" }}>{lookupMsg}</p> : null}
        {!manual ? (
          <button type="button" className="text-link link-plain" onClick={() => setManual(true)}>
            Not from Deed? Pick the brand and model ›
          </button>
        ) : (
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ti-brand">Brand</label>
              <select id="ti-brand" value={m.brand} onChange={(e) => setM({ ...m, brand: e.target.value })}>
                {["Lenovo", "HP", "Dell", "Apple", "Acer", "Asus", "Other"].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ti-model">Model</label>
              <input id="ti-model" value={m.model} onChange={(e) => setM({ ...m, model: e.target.value })} placeholder="e.g. ProBook 450 G3" />
            </div>
            <div className="field">
              <label htmlFor="ti-cpu">Processor</label>
              <select id="ti-cpu" value={m.processor} onChange={(e) => setM({ ...m, processor: e.target.value })}>
                {["Core i3", "Core i5", "Core i7", "Ryzen 5", "Ryzen 7", "Apple M1", "Other"].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ti-mem">Memory</label>
              <select id="ti-mem" value={m.memory} onChange={(e) => setM({ ...m, memory: e.target.value })}>
                {["4 GB", "8 GB", "16 GB", "32 GB"].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>
        )}
        <button
          type="button"
          className="btn btn-secondary btn-lg btn-block"
          disabled={manual ? m.model.trim().length < 2 : !device}
          onClick={() => {
            if (manual) setDevice({ ...m });
            setStep(2);
          }}
        >
          Continue
        </button>
      </div>

      <div hidden={step !== 2} className="stack-4">
        <h2 className="t-h2">What condition is it in?</h2>
        <div className="segments" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }} role="radiogroup" aria-label="Condition">
          {CONDITIONS.map((c) => (
            <label key={c.id} className="segment">
              <input type="radio" name="cond" checked={answers.condition === c.id} onChange={() => setAnswers({ ...answers, condition: c.id })} />
              <span className="segment-label">{c.label}</span>
              <span className="segment-delta">{c.hint}</span>
            </label>
          ))}
        </div>
        <p className="t-small" style={{ fontWeight: 700 }}>
          Powers on?
        </p>
        <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {[true, false].map((v) => (
            <label key={String(v)} className="segment">
              <input type="radio" name="power" checked={answers.powersOn === v} onChange={() => setAnswers({ ...answers, powersOn: v })} />
              <span className="segment-label">{v ? "Yes" : "No"}</span>
            </label>
          ))}
        </div>
        <p className="t-small" style={{ fontWeight: 700 }}>
          Charger
        </p>
        <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {[true, false].map((v) => (
            <label key={String(v)} className="segment">
              <input type="radio" name="charger" checked={answers.charger === v} onChange={() => setAnswers({ ...answers, charger: v })} />
              <span className="segment-label">{v ? "Included" : "Missing"}</span>
            </label>
          ))}
        </div>
        <p className="t-small" style={{ fontWeight: 700 }}>
          Photos
        </p>
        <PhotoPicker name="photo" purpose="trade_in" hint="the screen, the lid and the keyboard" onCount={setPhotoCount} />
        <button type="button" className="btn btn-secondary btn-lg btn-block" disabled={busy || photoCount < 2} onClick={toOffer}>
          {busy ? "Working it out…" : "See my offer"}
        </button>
        <button type="button" className="text-link link-plain" onClick={() => setStep(1)}>
          ‹ Back
        </button>
      </div>

      <div hidden={step !== 3} className="stack-4">
        <h2 className="t-h2">Your offer</h2>
        {offer ? (
          <>
            <div className="offer-card">
              <span className="t-small">Indicative · confirmed at inspection</span>
              <strong>KES {KES.format(settlement === "store_credit" ? offer.storeCredit : offer.indicative)}</strong>
              <span className="t-small">
                {device?.brand} {device?.model} · {answers.condition} · charger {answers.charger ? "included" : "missing"}
              </span>
            </div>
            <div className="option-cards" role="radiogroup" aria-label="How you'd like it">
              <label className="option-card">
                <input type="radio" name="settle" checked={settlement === "store_credit"} onChange={() => setSettlement("store_credit")} />
                <span className="option-text">
                  <strong>Store credit · KES {KES.format(offer.storeCredit)}</strong>
                  <span className="t-muted">+10% · use it on your next Deed order</span>
                </span>
              </label>
              <label className="option-card">
                <input type="radio" name="settle" checked={settlement === "mpesa"} onChange={() => setSettlement("mpesa")} />
                <span className="option-text">
                  <strong>M-Pesa · KES {KES.format(offer.indicative)}</strong>
                  <span className="t-muted">Paid after inspection</span>
                </span>
              </label>
            </div>
            <p className="t-small t-muted">Bring it to the Deed shop or any Deed Xpress point, or hand it over when you collect an order.</p>
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={booking}>
              {booking ? "Booking…" : "Book inspection"}
            </button>
          </>
        ) : null}
        <button type="button" className="text-link link-plain" onClick={() => setStep(2)}>
          ‹ Back
        </button>
      </div>
    </form>
  );
}
