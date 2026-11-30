"use client";

import { useActionState, useState } from "react";

import { type PlanFormState, startPlanAction } from "@/app/[lang]/account/lipa-pole-pole/actions";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const AMOUNTS = [2500, 5000, 7500];

/** New plan (A3.7): product → amount → terms. */
export function NewPlanForm({ productId, price, specLabel, specNote, terms, phone, months }: { productId: string; price: number; specLabel: string; specNote: string; terms: string; phone: string; months?: number }) {
  const [state, action, pending] = useActionState<PlanFormState, FormData>(startPlanAction, {});
  const suggested = months ? Math.ceil(price / months / 4.33 / 500) * 500 : 5000;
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
      <ol className="mini-steps" aria-label="Steps">
        <li className="is-done">
          <span>✓</span>Product
        </li>
        <li className={step === "amount" ? "is-now" : "is-done"}>
          <span>{step === "amount" ? 2 : "✓"}</span>Amount
        </li>
        <li className={step === "terms" ? "is-now" : ""}>
          <span>3</span>Terms
        </li>
      </ol>
      <div className="card" style={{ padding: "14px 16px" }}>
        <span className="t-small t-muted">Saving for</span>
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
              How much, how often?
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
                <span className="segment-label">Other</span>
              </label>
            </div>
            {other ? (
              <div className="field" style={{ marginTop: 10 }}>
                <label htmlFor="other">Amount (KES)</label>
                <input id="other" inputMode="numeric" value={other} onChange={(e) => setOther(e.target.value.replace(/\D/g, ""))} />
              </div>
            ) : null}
            <div className="segments" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 10 }}>
              {(["weekly", "monthly"] as const).map((f) => (
                <label key={f} className="segment">
                  <input type="radio" name="freq" checked={frequency === f} onChange={() => setFrequency(f)} />
                  <span className="segment-label">{f === "weekly" ? "Weekly" : "Monthly"}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="card" style={{ padding: "14px 16px" }}>
            <strong>{weeks ? `Collect in about ${weeks} ${weeks === 1 ? "week" : "weeks"}` : "Choose an amount"}</strong>
            <span className="t-small t-muted" style={{ display: "block" }}>
              Reminders by SMS · top-ups from KES 500 · no interest · held as a refundable deposit
            </span>
          </div>
          <button type="button" className="btn btn-secondary btn-lg btn-block" disabled={value < 500} onClick={() => setStep("terms")}>
            Review terms
          </button>
        </>
      ) : (
        <>
          <div className="card plan-terms">
            <h3 className="t-h3">Plan terms</h3>
            <ul>
              {terms.split("\n").map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <label className="check-row">
            <input type="checkbox" name="accept" />
            <span>I&apos;ve read and accept the plan terms.</span>
          </label>
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending}>
            {pending ? "Starting your plan…" : `Start plan and pay KES ${KES.format(value)} now`}
          </button>
          <button type="button" className="text-link link-plain" onClick={() => setStep("amount")}>
            ‹ Change the amount
          </button>
        </>
      )}
    </form>
  );
}
