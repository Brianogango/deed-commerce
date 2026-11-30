"use client";

import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useState, useTransition } from "react";

import { mockPaymentAction, resendPromptAction, retryCardAction } from "@/app/checkout/actions";

interface Status {
  state: string;
  payment: { status: string; method: "mpesa" | "card"; receipt: string | null; cardSummary: string | null; checkoutUrl: string | null; resends: number } | null;
  holdExpiresAt: string | null;
}

interface Props {
  number: string;
  total: number;
  phoneMasked: string;
  initial: Status;
  holdStartedAt: string;
  mock: boolean;
  collectLine: string;
  /** Where "Pay again" leads: checkout for cart orders, the pay page for confirm-then-pay. */
  retryHref?: string;
  icons: { check: ReactNode; xmark: ReactNode; clock: ReactNode; shield: ReactNode; card?: ReactNode };
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

function remaining(expiresAt: string | null, now: number) {
  if (!expiresAt) return 0;
  return Math.max(0, Date.parse(expiresAt) - now);
}

/**
 * Waiting for M-Pesa (A2.5) and the three ways a payment ends (A2.6).
 * The hold timer drains continuously. "Payment received" appears only after
 * the ERP has verified with Daraja and booked the payment, so this screen
 * polls the store, which asks the ERP. Success uses the receipt motion, never
 * a confetti burst.
 */
export function PaymentStatus({ number, total, phoneMasked, initial, holdStartedAt, mock, collectLine, retryHref = "/checkout", icons }: Props) {
  const [s, setS] = useState<Status>(initial);
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const poll = useCallback(async () => {
    try {
      const r = await fetch(`/api/orders/${number}/status`, { cache: "no-store" });
      if (r.ok) setS(await r.json());
    } catch {
      /* keep the last known state; the next poll retries */
    }
  }, [number]);

  const waiting = s.state === "AWAITING_PAYMENT" && s.payment?.status === "PENDING";

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (s.state !== "AWAITING_PAYMENT") return;
    const t = setInterval(poll, 3000);
    return () => clearInterval(t);
  }, [s.state, poll]);

  const left = remaining(s.holdExpiresAt, now);
  const totalMs = Math.max(1, Date.parse(s.holdExpiresAt ?? holdStartedAt) - Date.parse(holdStartedAt));
  const mm = Math.floor(left / 60000);
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const account = number.replace("-", "");

  const resend = () =>
    start(async () => {
      const r = await resendPromptAction(number);
      setNote(r.ok ? "We sent the prompt again." : (r.message ?? "We couldn't send it again."));
      await poll();
    });

  const cardAgain = () =>
    start(async () => {
      const r = await retryCardAction(number);
      if (r.ok && r.url) window.location.assign(r.url);
      else setNote(r.message ?? "We couldn't open the card page.");
    });
  const isCard = s.payment?.method === "card";

  // ------------------------------------------------------------ outcomes
  const paid = ["PAID", "PREPARING", "READY_TO_COLLECT", "OUT_FOR_DELIVERY", "COLLECTED", "DELIVERED", "COMPLETED"].includes(s.state);
  if (paid || s.state === "PAID_NEEDS_RESOLUTION") {
    return (
      <div className="outcome receipt-in" role="status">
        <span className="outcome-mark ok">{icons.check}</span>
        <h1 className="t-h1">{s.state === "PAID_NEEDS_RESOLUTION" ? "Payment received" : "Paid. It's yours."}</h1>
        <p className="t-small t-muted">{s.payment?.receipt ? `M-Pesa ${s.payment.receipt} · booked by Deed` : s.payment?.cardSummary ? `${s.payment.cardSummary} · booked by Deed` : "Booked by Deed"}</p>
        {s.state === "PAID_NEEDS_RESOLUTION" ? (
          <p className="notice notice-warning">Your payment arrived after the hold ended and the item had sold. We&apos;ll offer an equivalent unit or a refund within one business day.</p>
        ) : null}
        <dl className="outcome-rows card">
          <div>
            <dt>Order</dt>
            <dd>{number}</dd>
          </div>
          <div>
            <dt>Tax invoice</dt>
            <dd>Issuing…</dd>
          </div>
          <div>
            <dt>Collect</dt>
            <dd>{collectLine}</dd>
          </div>
        </dl>
        <Link href={`/orders/${number}`} className="btn btn-secondary btn-lg btn-block">
          See your collection pass
        </Link>
      </div>
    );
  }

  if (s.state === "PAYMENT_EXPIRED" || (s.state === "AWAITING_PAYMENT" && left === 0 && s.payment?.status !== "FAILED" && s.payment?.status !== "CANCELLED")) {
    return (
      <div className="outcome" role="status">
        <span className="outcome-mark warn">{icons.clock}</span>
        <h1 className="t-h1">Time ran out</h1>
        <p className="t-body2">{retryHref === "/checkout" ? "We released your items. They may still be available." : "The prompt expired. Your confirmed price still holds until its deadline."}</p>
        <Link href={retryHref} className="btn btn-secondary btn-lg btn-block">
          Pay again
        </Link>
        <p className="notice notice-info">
          {icons.shield}
          <span>{isCard ? "If your card was charged, we will match the payment and confirm by SMS; otherwise nothing is taken." : "If you did pay and see an M-Pesa message, we will match it automatically and confirm by SMS."}</span>
        </p>
      </div>
    );
  }

  if (s.payment && (s.payment.status === "FAILED" || s.payment.status === "CANCELLED")) {
    return (
      <div className="outcome" role="status">
        <span className="outcome-mark bad">{icons.xmark}</span>
        <h1 className="t-h1">Payment not completed</h1>
        <p className="t-body2">{isCard ? "The card payment was declined or cancelled. Nothing was charged." : "You cancelled the M-Pesa prompt or entered a wrong PIN. Nothing was charged."}</p>
        {isCard && left > 0 ? (
          <>
            <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={cardAgain} disabled={busy}>
              {busy ? "Opening…" : "Try the card again"}
            </button>
            <button type="button" className="btn btn-outline btn-lg btn-block" onClick={resend} disabled={busy}>
              Pay by M-Pesa instead
            </button>
          </>
        ) : left > 0 ? (
          <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={resend} disabled={busy}>
            {busy ? "Sending…" : "Try again"}
          </button>
        ) : (
          <Link href={retryHref} className="btn btn-secondary btn-lg btn-block">
            Try again
          </Link>
        )}
        <Link href="/cart" className="text-link">
          Back to your cart ›
        </Link>
        {note ? <p className="t-small t-muted">{note}</p> : null}
      </div>
    );
  }

  // ------------------------------------------------------------ waiting
  if (isCard) {
    return (
      <div className="pay-wait">
        <h1 className="t-h1">Finishing your card payment</h1>
        <div className="pay-prompt">
          <div className="card-wait-art" aria-hidden="true">
            {icons.card}
          </div>
          <div className="pay-copy">
            <h2 className="t-h3">Waiting for the card provider.</h2>
            <p className="t-small t-body2">KES {KES.format(total)} for order {number}. As soon as the provider confirms and Deed books it, this page updates.</p>
            <div className="hold-row">
              <span>Items held for you</span>
              <strong aria-live="off">
                {mm}:{ss}
              </strong>
            </div>
            <div className="hold-track" role="progressbar" aria-label="Time left on your hold" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((left / totalMs) * 100)}>
              <span style={{ transform: `scaleX(${Math.min(1, left / totalMs)})` }} />
            </div>
            {s.payment?.checkoutUrl ? (
              <a className="text-link link-plain" href={s.payment.checkoutUrl}>
                Back to the card page ›
              </a>
            ) : null}
            <button type="button" className="text-link link-plain" onClick={resend} disabled={busy}>
              {busy ? "Sending…" : "Pay by M-Pesa instead"}
            </button>
            {note ? <p className="t-small t-muted" role="status">{note}</p> : null}
          </div>
        </div>
        <p className="notice notice-info">
          {icons.shield}
          <span>Deed never sees your card number. We mark this paid only once the payment is booked. Closing this screen is safe.</span>
        </p>
      </div>
    );
  }

  return (
    <div className="pay-wait">
      <h1 className="t-h1">Check your phone</h1>
      <div className="pay-prompt">
        <div className="phone-art" aria-hidden="true">
          <div className="phone-screen">
            <p>
              Do you want to pay Ksh {KES.format(total)}.00 to DEED TECHNOLOGIES? Account {account}.
            </p>
            <span className="pin">Enter M-PESA PIN · ••••</span>
            <span className="prompt-actions">
              <b>CANCEL</b>
              <b>SEND</b>
            </span>
          </div>
        </div>
        <div className="pay-copy">
          <h2 className="t-h3">Enter your M-Pesa PIN.</h2>
          <p className="t-small t-body2">
            We sent a prompt for KES {KES.format(total)} to {phoneMasked}. It says Deed Technologies and account {account}, so you know it&apos;s genuine.
          </p>
          <div className="hold-row">
            <span>Items held for you</span>
            <strong aria-live="off">
              {mm}:{ss}
            </strong>
          </div>
          <div className="hold-track" role="progressbar" aria-label="Time left on your hold" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((left / totalMs) * 100)}>
            <span style={{ transform: `scaleX(${Math.min(1, left / totalMs)})` }} />
          </div>
          <p className="t-small t-muted">If time runs out the items are released and you can pay again.</p>
          {waiting ? (
            <button type="button" className="text-link link-plain" onClick={resend} disabled={busy || (s.payment?.resends ?? 0) >= 1}>
              {(s.payment?.resends ?? 0) >= 1 ? "Prompt sent again" : busy ? "Sending…" : "No prompt? Send it again"}
            </button>
          ) : null}
          {note ? <p className="t-small t-muted" role="status">{note}</p> : null}
        </div>
      </div>
      <p className="notice notice-info">
        {icons.shield}
        <span>We confirm with Safaricom before marking this paid. Closing this screen is safe.</span>
      </p>

      {mock ? (
        <div className="dev-panel" role="note">
          <strong>Test site: play the customer&apos;s phone (mock ERP)</strong>
          <div className="chips">
            <button type="button" className="chip chip-sm" onClick={() => start(async () => { await mockPaymentAction(number, "booked"); await poll(); })}>
              Enter PIN (pay)
            </button>
            <button type="button" className="chip chip-sm" onClick={() => start(async () => { await mockPaymentAction(number, "cancelled"); await poll(); })}>
              Cancel prompt
            </button>
            <button type="button" className="chip chip-sm" onClick={() => start(async () => { await mockPaymentAction(number, "expired"); await poll(); })}>
              Let the hold run out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
