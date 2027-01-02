"use client";

import { shopRules } from "@/lib/shop-rules";
import { useActionState, useState } from "react";

import { type PlanFormState, startPlanAction } from "@/app/[lang]/account/lipa-pole-pole/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    steps: "Steps",
    product: "Product",
    amount: "Amount",
    terms: "Terms",
    savingFor: "Saving for",
    howMuch: "How much, how often?",
    other: "Other",
    amountKes: "Amount (KES)",
    weekly: "Weekly",
    monthly: "Monthly",
    collectIn: (w: number) => `Collect in about ${w} ${w === 1 ? "week" : "weeks"}`,
    chooseAmount: "Choose an amount",
    reminders: "Reminders by SMS · top-ups from KES {minTopUp} · no interest · held as a refundable deposit",
    review: "Review terms",
    planTerms: "Plan terms",
    accept: "I've read and accept the plan terms.",
    starting: "Starting your plan…",
    start: (a: string) => `Start plan and pay KES ${a} now`,
    change: "‹ Change the amount",
  },
  sw: {
    steps: "Hatua",
    product: "Bidhaa",
    amount: "Kiasi",
    terms: "Masharti",
    savingFor: "Unawekea akiba",
    howMuch: "Kiasi gani, mara ngapi?",
    other: "Kingine",
    amountKes: "Kiasi (KES)",
    weekly: "Kila wiki",
    monthly: "Kila mwezi",
    collectIn: (w: number) => `Chukua baada ya takriban wiki ${w}`,
    chooseAmount: "Chagua kiasi",
    reminders: "Vikumbusho kwa SMS · nyongeza kuanzia KES {minTopUp} · hakuna riba · inashikiliwa kama amana inayorejesheka",
    review: "Kagua masharti",
    planTerms: "Masharti ya mpango",
    accept: "Nimesoma na kukubali masharti ya mpango.",
    starting: "Tunaanzisha mpango wako…",
    start: (a: string) => `Anza mpango na ulipe KES ${a} sasa`,
    change: "‹ Badilisha kiasi",
  },
});

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const AMOUNTS = [2500, 5000, 7500];

/** New plan (A3.7): product → amount → terms. */
export function NewPlanForm({ productId, price, specLabel, specNote, terms, phone, months }: { productId: string; price: number; specLabel: string; specNote: string; terms: string; phone: string; months?: number }) {
  const t = T[useLang()];
  const [state, action, pending] = useActionState<PlanFormState, FormData>(startPlanAction, {});
  const min = shopRules().minTopUp;
  const suggested = Math.max(min, months ? Math.ceil(price / months / 4.33 / 500) * 500 : 5000);
  const [amount, setAmount] = useState<number>(AMOUNTS.includes(suggested) ? suggested : 5000);
  const [other, setOther] = useState(AMOUNTS.includes(suggested) ? "" : String(suggested));
  const [frequency, setFrequency] = useState<"weekly" | "monthly">("weekly");
  const [step, setStep] = useState<"amount" | "terms">("amount");
  const value = other ? Number(other) || 0 : amount;
  const periods = value > 0 ? Math.ceil(price / value) : 0;
  const weeks = frequency === "weekly" ? periods : Math.round(periods * 4.33);

  return (
    <form action={action} className="stack-4">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="amount" value={value} />
      <input type="hidden" name="frequency" value={frequency} />
      <input type="hidden" name="phone" value={phone} />
      <ol className="mini-steps" aria-label={t.steps}>
        <li className="is-done">
          <span>✓</span>
          {t.product}
        </li>
        <li className={step === "amount" ? "is-now" : "is-done"}>
          <span>{step === "amount" ? 2 : "✓"}</span>
          {t.amount}
        </li>
        <li className={step === "terms" ? "is-now" : ""}>
          <span>3</span>
          {t.terms}
        </li>
      </ol>
      <div className="card" style={{ padding: "14px 16px" }}>
        <span className="t-small t-muted">{t.savingFor}</span>
        <strong style={{ display: "block" }}>{specLabel}</strong>
        <span className="t-small t-muted">
          {specNote} · KES {KES.format(price)}
        </span>
      </div>
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}

      {step === "amount" ? (
        <>
          <fieldset className="segmented">
            <legend className="t-h3" style={{ marginBottom: 10 }}>
              {t.howMuch}
            </legend>
            <div className="segments" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
              {AMOUNTS.map((a) => (
                <label key={a} className="segment">
                  <input
                    type="radio"
                    name="amt"
                    checked={!other && amount === a}
                    onChange={() => {
                      setAmount(a);
                      setOther("");
                    }}
                  />
                  <span className="segment-label">{KES.format(a)}</span>
                </label>
              ))}
              <label className="segment">
                <input type="radio" name="amt" checked={Boolean(other)} onChange={() => setOther(String(amount))} />
                <span className="segment-label">{t.other}</span>
              </label>
            </div>
            {other ? (
              <div className="field" style={{ marginTop: 10 }}>
                <label htmlFor="other">{t.amountKes}</label>
                <input id="other" inputMode="numeric" value={other} onChange={(e) => setOther(e.target.value.replace(/\D/g, ""))} />
              </div>
            ) : null}
            <div className="segments" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 10 }}>
              {(["weekly", "monthly"] as const).map((f) => (
                <label key={f} className="segment">
                  <input type="radio" name="freq" checked={frequency === f} onChange={() => setFrequency(f)} />
                  <span className="segment-label">{f === "weekly" ? t.weekly : t.monthly}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="card" style={{ padding: "14px 16px" }}>
            <strong>{weeks ? t.collectIn(weeks) : t.chooseAmount}</strong>
            <span className="t-small t-muted" style={{ display: "block" }}>
              {t.reminders}
            </span>
          </div>
          <button type="button" className="btn btn-secondary btn-lg btn-block" disabled={value < min} onClick={() => setStep("terms")}>
            {t.review}
          </button>
        </>
      ) : (
        <>
          <div className="card plan-terms">
            <h3 className="t-h3">{t.planTerms}</h3>
            <ul>
              {terms.split("\n").map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <label className="check-row">
            <input type="checkbox" name="accept" />
            <span>{t.accept}</span>
          </label>
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending} aria-busy={pending}>
            {pending ? t.starting : t.start(KES.format(value))}
          </button>
          <button type="button" className="text-link link-plain" onClick={() => setStep("amount")}>
            {t.change}
          </button>
        </>
      )}
    </form>
  );
}
