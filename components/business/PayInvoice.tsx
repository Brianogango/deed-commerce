"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { invoicePaymentAction, payInvoiceAction, payOrderAction } from "@/app/b/portal-actions";

const KES = new Intl.NumberFormat("en-KE");
const POLL_MS = 3000;
/** Stop asking after this long; the prompt has timed out on the phone by then. */
const GIVE_UP_MS = 3 * 60_000;

type Stage = { kind: "form"; error?: string } | { kind: "sending" } | { kind: "waiting"; ref: string; amount: number; since: number } | { kind: "paid"; amount: number; receipt?: string } | { kind: "failed"; reason: string };

/**
 * Statements → Pay: send an M-Pesa prompt for an invoice to a phone, then wait
 * for the ERP to book it. Part payments are allowed (the amount starts at the balance).
 * With `order`, it pays an upfront order's proforma instead, always in full.
 */
export function PayInvoice({ invoiceNumber, balance, phone, order = false }: { invoiceNumber: string; balance: number; phone: string; order?: boolean }) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ kind: "form" });
  const [tel, setTel] = useState(phone);
  const [amount, setAmount] = useState(String(Math.round(balance)));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  useEffect(() => {
    if (stage.kind !== "waiting") return;
    const { ref, amount: paying, since } = stage;
    timer.current = setTimeout(async () => {
      const r = await invoicePaymentAction(ref).catch(() => null);
      if (r?.status === "booked") {
        setStage({ kind: "paid", amount: r.amount ?? paying, receipt: r.mpesaReceipt });
        router.refresh();
      } else if (r && r.status !== "pending") {
        setStage({ kind: "failed", reason: r.failureReason ?? "M-Pesa didn't take the payment." });
      } else if (Date.now() - since > GIVE_UP_MS) {
        setStage({ kind: "failed", reason: "We didn't hear back from M-Pesa. If you paid, this page updates once Deed receives it." });
      } else {
        setStage({ ...stage });
      }
    }, POLL_MS);
    return () => void (timer.current && clearTimeout(timer.current));
  }, [stage, router]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setStage({ kind: "sending" });
    const r = await (order ? payOrderAction(invoiceNumber, tel) : payInvoiceAction(invoiceNumber, tel, amount)).catch(() => ({ error: "We couldn't send the M-Pesa prompt just now. Try again." }));
    if ("error" in r) setStage({ kind: "form", error: r.error });
    else setStage({ kind: "waiting", ref: r.paymentRef, amount: r.amount, since: Date.now() });
  }

  if (stage.kind === "waiting")
    return (
      <div className="pay-wait" role="status">
        <span className="reg-spinner" aria-hidden="true" />
        <span>
          <strong>Check {tel} for the M-Pesa prompt</strong>
          <span className="t-small t-muted">
            Enter your PIN to pay KES {KES.format(stage.amount)} for {invoiceNumber}. This updates by itself.
          </span>
        </span>
      </div>
    );
  if (stage.kind === "paid")
    return (
      <p className="notice notice-success" role="status">
        Paid KES {KES.format(stage.amount)}
        {stage.receipt ? ` (M-Pesa ${stage.receipt})` : ""}. {order ? "Deed is preparing your order; the invoice and receipt are on their way by email." : "The receipt is on its way by email."}
      </p>
    );

  return (
    <form className="pay-form stack-3" onSubmit={send} noValidate>
      {stage.kind === "failed" ? (
        <p className="notice notice-error" role="alert">
          {stage.reason} You can try again.
        </p>
      ) : null}
      {stage.kind === "form" && stage.error ? (
        <p className="notice notice-error" role="alert">
          {stage.error}
        </p>
      ) : null}
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`pay-tel-${invoiceNumber}`}>M-Pesa number</label>
          <input id={`pay-tel-${invoiceNumber}`} type="tel" inputMode="tel" autoComplete="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="0712 345 678" />
        </div>
        {order ? null : (
        <div className="field">
          <label htmlFor={`pay-amt-${invoiceNumber}`}>Amount (KES)</label>
          <input id={`pay-amt-${invoiceNumber}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))} />
          {Number(amount) < balance ? <span className="hint">Part payment. KES {KES.format(Math.max(0, balance - Number(amount || 0)))} will still be open.</span> : null}
        </div>
        )}
      </div>
      <button type="submit" className="btn btn-primary" disabled={stage.kind === "sending"}>
        {stage.kind === "sending" ? "Sending the prompt…" : `Send M-Pesa prompt for KES ${KES.format(Number(amount || 0))}`}
      </button>
    </form>
  );
}
