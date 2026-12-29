"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import { type BookState, bookTradeInAction, lookupSerialAction, quoteAction } from "@/app/[lang]/trade-in/actions";
import type { Answers, Device, Quote, TradeInCondition } from "@/lib/erp/tradeins";

import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

import { PhotoPicker } from "../PhotoPicker";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const T = texts({
  en: {
    conditions: { good: ["Good", "Light wear"], fair: ["Fair", "Marks, worn keys"], poor: ["Poor", "Faults"] },
    notFound: "We couldn't find that serial in Deed's sales. Pick the brand and model instead.",
    steps: "Steps",
    stepNames: ["Device", "Condition", "Offer"],
    fromDeed: "Bought it from Deed?",
    fromDeedText: "Enter the serial and we fill in the model and specification from your purchase.",
    serial: "Serial number",
    serialPh: "Serial number, e.g. PF1A2K22",
    looking: "Looking…",
    lookUp: "Look up",
    notFromDeed: "Not from Deed? Pick the brand and model ›",
    brand: "Brand",
    other: "Other",
    model: "Model",
    modelPh: "e.g. ProBook 450 G3",
    processor: "Processor",
    memory: "Memory",
    continue: "Continue",
    whatCondition: "What condition is it in?",
    condition: "Condition",
    powersOn: "Powers on?",
    yes: "Yes",
    no: "No",
    charger: "Charger",
    included: "Included",
    missing: "Missing",
    photos: "Photos",
    photoHint: "the screen, the lid and the keyboard",
    working: "Working it out…",
    seeOffer: "See my offer",
    back: "‹ Back",
    yourOffer: "Your offer",
    indicative: "Indicative · confirmed at inspection",
    chargerState: (inc: boolean) => `charger ${inc ? "included" : "missing"}`,
    howLike: "How you'd like it",
    credit: (a: string) => `Store credit · KES ${a}`,
    creditNote: "+10% · use it on your next Deed order",
    mpesa: (a: string) => `M-Pesa · KES ${a}`,
    mpesaNote: "Paid after inspection",
    bring: "Bring it to the Deed shop or any Deed Xpress point, or hand it over when you collect an order.",
    booking: "Booking…",
    book: "Book inspection",
    lockTitle: "Lock in this offer",
    lockText: "Sign in to add photos and book the inspection. We keep what you told us, so you won't need to type it again.",
    lockCta: "Sign in to continue",
    restored: "Welcome back. Add 2 to 4 photos to confirm your offer.",
  },
  sw: {
    conditions: { good: ["Nzuri", "Imechakaa kidogo"], fair: ["Wastani", "Alama, vitufe vilivyochakaa"], poor: ["Mbaya", "Ina hitilafu"] },
    notFound: "Hatukupata namba hiyo ya siri kwenye mauzo ya Deed. Chagua chapa na modeli badala yake.",
    steps: "Hatua",
    stepNames: ["Kifaa", "Hali", "Bei"],
    fromDeed: "Uliinunua kutoka Deed?",
    fromDeedText: "Weka namba ya siri ya kifaa tujaze modeli na vipimo kutoka kwenye ununuzi wako.",
    serial: "Namba ya siri ya kifaa",
    serialPh: "Namba ya siri, mf. PF1A2K22",
    looking: "Inatafuta…",
    lookUp: "Tafuta",
    notFromDeed: "Si kutoka Deed? Chagua chapa na modeli ›",
    brand: "Chapa",
    other: "Nyingine",
    model: "Modeli",
    modelPh: "mf. ProBook 450 G3",
    processor: "Prosesa",
    memory: "Memory",
    continue: "Endelea",
    whatCondition: "Iko katika hali gani?",
    condition: "Hali",
    powersOn: "Inawaka?",
    yes: "Ndiyo",
    no: "Hapana",
    charger: "Chaja",
    included: "Ipo",
    missing: "Haipo",
    photos: "Picha",
    photoHint: "skrini, kifuniko na kibodi",
    working: "Tunakokotoa…",
    seeOffer: "Ona bei yangu",
    back: "‹ Rudi",
    yourOffer: "Bei yako",
    indicative: "Makadirio · yanathibitishwa wakati wa ukaguzi",
    chargerState: (inc: boolean) => `chaja ${inc ? "ipo" : "haipo"}`,
    howLike: "Ungependa ulipwe vipi",
    credit: (a: string) => `Salio la duka · KES ${a}`,
    creditNote: "+10% · litumie kwenye oda yako ijayo ya Deed",
    mpesa: (a: string) => `M-Pesa · KES ${a}`,
    mpesaNote: "Inalipwa baada ya ukaguzi",
    bring: "Ilete kwenye duka la Deed au kituo chochote cha Deed Xpress, au uikabidhi unapochukua oda.",
    booking: "Inaweka…",
    book: "Weka miadi ya ukaguzi",
    lockTitle: "Funga bei hii",
    lockText: "Ingia uongeze picha na kuweka miadi ya ukaguzi. Tunahifadhi ulichotueleza, kwa hivyo hutahitaji kukiandika tena.",
    lockCta: "Ingia kuendelea",
    restored: "Karibu tena. Ongeza picha 2 hadi 4 kuthibitisha bei yako.",
  },
});
const CONDITION_IDS: TradeInCondition[] = ["good", "fair", "poor"];

/**
 * Trade-in (A1.15): serial lookup against Deed sales history (or brand and
 * model), condition questions matching the ERP's good / fair / poor, 2–4
 * photos, then an indicative offer settled as store credit or M-Pesa.
 */
const KEPT = "deed:trade-in";

export function TradeInFlow({ guest = false }: { guest?: boolean }) {
  const t = T[useLang()];
  const CONDITIONS = CONDITION_IDS.map((id) => ({ id, label: t.conditions[id][0] ?? "", hint: t.conditions[id][1] ?? "" }));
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
  const [restored, setRestored] = useState(false);

  // Guests get the estimate first and sign in only to lock it in; afterwards their answers come back here.
  useEffect(() => {
    if (guest) return;
    try {
      const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as { device: Device; answers: Answers; settlement: "store_credit" | "mpesa"; at: number } | null;
      localStorage.removeItem(KEPT);
      if (!kept?.device?.model || Date.now() - kept.at > 86_400_000) return;
      setManual(true);
      setM({ ...kept.device });
      setDevice(kept.device);
      setAnswers(kept.answers);
      setSettlement(kept.settlement === "mpesa" ? "mpesa" : "store_credit");
      setRestored(true);
      setStep(2);
    } catch {
      /* nothing kept */
    }
  }, [guest]);

  const keepForSignIn = () => {
    try {
      localStorage.setItem(KEPT, JSON.stringify({ device, answers, settlement, at: Date.now() }));
    } catch {
      /* private browsing: they answer again after signing in */
    }
  };

  const look = () =>
    start(async () => {
      const d = await lookupSerialAction(serial);
      if (d) {
        setDevice(d);
        setLookupMsg(null);
      } else {
        setDevice(null);
        setLookupMsg(t.notFound);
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
      <ol className="mini-steps" aria-label={t.steps}>
        {t.stepNames.map((s, i) => (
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
        {guest ? null : (
          <>
        <h2 className="t-h2">{t.fromDeed}</h2>
        <p className="t-small t-muted">{t.fromDeedText}</p>
        <div className="search-page-form" style={{ marginTop: 0 }}>
          <label className="search-field">
            <span className="visually-hidden">{t.serial}</span>
            <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder={t.serialPh} autoCapitalize="characters" />
          </label>
          <button type="button" className="btn btn-outline" onClick={look} disabled={busy || serial.trim().length < 5} aria-busy={busy}>
            {busy ? t.looking : t.lookUp}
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
          </>
        )}
        {!manual && !guest ? (
          <button type="button" className="text-link link-plain" onClick={() => setManual(true)}>
            {t.notFromDeed}
          </button>
        ) : (
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ti-brand">{t.brand}</label>
              <select id="ti-brand" value={m.brand} onChange={(e) => setM({ ...m, brand: e.target.value })}>
                {["Lenovo", "HP", "Dell", "Apple", "Acer", "Asus", "Other"].map((b) => (
                  <option key={b} value={b}>
                    {b === "Other" ? t.other : b}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ti-model">{t.model}</label>
              <input id="ti-model" value={m.model} onChange={(e) => setM({ ...m, model: e.target.value })} placeholder={t.modelPh} />
            </div>
            <div className="field">
              <label htmlFor="ti-cpu">{t.processor}</label>
              <select id="ti-cpu" value={m.processor} onChange={(e) => setM({ ...m, processor: e.target.value })}>
                {["Core i3", "Core i5", "Core i7", "Ryzen 5", "Ryzen 7", "Apple M1", "Other"].map((b) => (
                  <option key={b} value={b}>
                    {b === "Other" ? t.other : b}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ti-mem">{t.memory}</label>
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
          disabled={manual || guest ? m.model.trim().length < 2 : !device}
          onClick={() => {
            if (manual || guest) setDevice({ ...m });
            setStep(2);
          }}
        >
          {t.continue}
        </button>
      </div>

      <div hidden={step !== 2} className="stack-4">
        <h2 className="t-h2">{t.whatCondition}</h2>
        <div className="segments" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }} role="radiogroup" aria-label={t.condition}>
          {CONDITIONS.map((c) => (
            <label key={c.id} className="segment">
              <input type="radio" name="cond" checked={answers.condition === c.id} onChange={() => setAnswers({ ...answers, condition: c.id })} />
              <span className="segment-label">{c.label}</span>
              <span className="segment-delta">{c.hint}</span>
            </label>
          ))}
        </div>
        <p className="t-small" style={{ fontWeight: 700 }}>
          {t.powersOn}
        </p>
        <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {[true, false].map((v) => (
            <label key={String(v)} className="segment">
              <input type="radio" name="power" checked={answers.powersOn === v} onChange={() => setAnswers({ ...answers, powersOn: v })} />
              <span className="segment-label">{v ? t.yes : t.no}</span>
            </label>
          ))}
        </div>
        <p className="t-small" style={{ fontWeight: 700 }}>
          {t.charger}
        </p>
        <div className="segments" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {[true, false].map((v) => (
            <label key={String(v)} className="segment">
              <input type="radio" name="charger" checked={answers.charger === v} onChange={() => setAnswers({ ...answers, charger: v })} />
              <span className="segment-label">{v ? t.included : t.missing}</span>
            </label>
          ))}
        </div>
        {guest ? null : (
          <>
            {restored ? <p className="notice">{t.restored}</p> : null}
            <p className="t-small" style={{ fontWeight: 700 }}>
              {t.photos}
            </p>
            <PhotoPicker name="photo" purpose="trade_in" hint={t.photoHint} onCount={setPhotoCount} />
          </>
        )}
        <button type="button" className="btn btn-secondary btn-lg btn-block" disabled={busy || (!guest && photoCount < 2)} aria-busy={busy} onClick={toOffer}>
          {busy ? t.working : t.seeOffer}
        </button>
        <button type="button" className="text-link link-plain" onClick={() => setStep(1)}>
          {t.back}
        </button>
      </div>

      <div hidden={step !== 3} className="stack-4">
        <h2 className="t-h2">{t.yourOffer}</h2>
        {offer ? (
          <>
            <div className="offer-card">
              <span className="t-small">{t.indicative}</span>
              <strong>KES {KES.format(settlement === "store_credit" ? offer.storeCredit : offer.indicative)}</strong>
              <span className="t-small">
                {device?.brand} {device?.model} · {(t.conditions[answers.condition][0] ?? "").toLowerCase()} · {t.chargerState(answers.charger)}
              </span>
            </div>
            <div className="option-cards" role="radiogroup" aria-label={t.howLike}>
              <label className="option-card">
                <input type="radio" name="settle" checked={settlement === "store_credit"} onChange={() => setSettlement("store_credit")} />
                <span className="option-text">
                  <strong>{t.credit(KES.format(offer.storeCredit))}</strong>
                  <span className="t-muted">{t.creditNote}</span>
                </span>
              </label>
              <label className="option-card">
                <input type="radio" name="settle" checked={settlement === "mpesa"} onChange={() => setSettlement("mpesa")} />
                <span className="option-text">
                  <strong>{t.mpesa(KES.format(offer.indicative))}</strong>
                  <span className="t-muted">{t.mpesaNote}</span>
                </span>
              </label>
            </div>
            <p className="t-small t-muted">{t.bring}</p>
            {guest ? (
              <div className="stack-3">
                <p className="t-small">
                  <strong>{t.lockTitle}.</strong> {t.lockText}
                </p>
                <a href="/sign-in?next=%2Ftrade-in%23offer" className="btn btn-primary btn-lg btn-block" onClick={keepForSignIn}>
                  {t.lockCta}
                </a>
              </div>
            ) : (
              <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={booking} aria-busy={booking}>
                {booking ? t.booking : t.book}
              </button>
            )}
          </>
        ) : null}
        <button type="button" className="text-link link-plain" onClick={() => setStep(2)}>
          {t.back}
        </button>
      </div>
    </form>
  );
}
