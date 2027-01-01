"use client";

import Link from "@/components/StoreLink";
import { type ReactNode, useCallback, useEffect, useState, useTransition } from "react";

import { mockPaymentAction, resendPromptAction, retryCardAction } from "@/app/[lang]/checkout/actions";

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
  /** False while the ERP sends no M-Pesa prompts: "Pay by M-Pesa instead" is not offered. */
  mpesaOn?: boolean;
  collectLine: string;
  /** "We've texted a confirmation to 07••…" (sent when the payment is booked). */
  confirmLine?: string;
  /** The payment receipt PDF (app/api/orders/[number]/receipt). */
  receiptHref?: string;
  /** What was bought, for the receipt on the success screen. */
  items?: { name: string; quantity: number; lineTotal: number; image: string | null }[];
  /** Where "Pay again" leads: checkout for cart orders, the pay page for confirm-then-pay. */
  retryHref?: string;
  icons: { check: ReactNode; xmark: ReactNode; clock: ReactNode; shield: ReactNode; card?: ReactNode; download?: ReactNode };
  t: Record<keyof (typeof import("@/lib/i18n/en"))["en"]["payment"], string>;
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
export function PaymentStatus({ number, total, phoneMasked, initial, holdStartedAt, mock, mpesaOn = true, collectLine, confirmLine, receiptHref, items = [], retryHref = "/checkout", icons, t }: Props) {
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
      setNote(r.ok ? t.sentAgain : (r.message ?? t.couldntSend));
      await poll();
    });

  const cardAgain = () =>
    start(async () => {
      const r = await retryCardAction(number);
      if (r.ok && r.url) window.location.assign(r.url);
      else setNote(r.message ?? t.couldntCard);
    });
  const isCard = s.payment?.method === "card";

  // ------------------------------------------------------------ outcomes
  const paid = ["PAID", "PREPARING", "READY_TO_COLLECT", "OUT_FOR_DELIVERY", "COLLECTED", "DELIVERED", "COMPLETED"].includes(s.state);
  if (paid || s.state === "PAID_NEEDS_RESOLUTION") {
    return (
      <div className="outcome receipt-in" role="status">
        <span className="success-mark" aria-hidden="true">
          <svg viewBox="0 0 80 80">
            <circle className="success-ring" cx="40" cy="40" r="36" />
            <path className="success-tick" d="M24 41.5l10.5 10.5L57 29.5" />
          </svg>
        </span>
        <h1 className="t-h1">{s.state === "PAID_NEEDS_RESOLUTION" ? t.received : t.paid}</h1>
        <p className="t-small t-muted">{s.payment?.receipt ? `M-Pesa ${s.payment.receipt} · ${t.bookedBy}` : s.payment?.cardSummary ? `${s.payment.cardSummary} · ${t.bookedBy}` : t.booked}</p>
        {confirmLine ? (
          <p className="confirm-sent">
            {icons.check}
            <span>{confirmLine}</span>
          </p>
        ) : null}
        {s.state === "PAID_NEEDS_RESOLUTION" ? (
          <p className="notice notice-warning">{t.lateNote}</p>
        ) : null}
        <div className="receipt-card card">
          {items.length ? (
            <>
              <p className="field-legend">{t.youBought}</p>
              <ul className="receipt-items">
                {items.map((i, n) => (
                  <li key={`${i.name}-${n}`} style={{ animationDelay: `${180 + n * 70}ms` }}>
                    {i.image ? (
                      <span className="mini-well">
                        <img src={i.image} alt="" />
                      </span>
                    ) : (
                      <span className="receipt-dot" aria-hidden="true" />
                    )}
                    <span className="receipt-name">
                      {i.quantity > 1 ? `${i.quantity} × ` : ""}
                      {i.name}
                    </span>
                    <span className="receipt-price">KES {KES.format(i.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <div className="receipt-total">
                <span>{t.paidTotal}</span>
                <strong>KES {KES.format(total)}</strong>
              </div>
            </>
          ) : null}
          <dl className="outcome-rows">
            <div>
              <dt>{t.order}</dt>
              <dd>{number}</dd>
            </div>
            <div>
              <dt>{t.invoice}</dt>
              <dd>{t.issuing}</dd>
            </div>
            <div>
              <dt>{t.collect}</dt>
              <dd>{collectLine}</dd>
            </div>
          </dl>
        </div>
        <div className="success-actions">
          {receiptHref ? (
            <a href={receiptHref} className="btn btn-secondary btn-lg" download>
              {icons.download}
              {t.downloadReceipt}
            </a>
          ) : null}
          <Link href={`/orders/${number}`} className="btn btn-primary btn-lg">
            {t.seePass}
          </Link>
        </div>
        <Link href="/" className="text-link">
          {t.keepShopping}
        </Link>
      </div>
    );
  }

  if (s.state === "PAYMENT_EXPIRED" || (s.state === "AWAITING_PAYMENT" && left === 0 && s.payment?.status !== "FAILED" && s.payment?.status !== "CANCELLED")) {
    return (
      <div className="outcome" role="status">
        <span className="outcome-mark warn">{icons.clock}</span>
        <h1 className="t-h1">{t.timeOut}</h1>
        <p className="t-body2">{retryHref === "/checkout" ? t.released : t.promptExpired}</p>
        <Link href={retryHref} className="btn btn-secondary btn-lg btn-block">
          {t.payAgain}
        </Link>
        <p className="notice notice-info">
          {icons.shield}
          <span>{isCard ? t.cardCharged : t.mpesaPaid}</span>
        </p>
      </div>
    );
  }

  if (s.payment && (s.payment.status === "FAILED" || s.payment.status === "CANCELLED")) {
    return (
      <div className="outcome" role="status">
        <span className="outcome-mark bad">{icons.xmark}</span>
        <h1 className="t-h1">{t.notCompleted}</h1>
        <p className="t-body2">{isCard ? t.cardDeclined : t.mpesaCancelled}</p>
        {isCard && left > 0 ? (
          <>
            <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={cardAgain} disabled={busy} aria-busy={busy}>
              {busy ? t.opening : t.cardAgain}
            </button>
            {mpesaOn ? (
              <button type="button" className="btn btn-outline btn-lg btn-block" onClick={resend} disabled={busy} aria-busy={busy}>
                {t.mpesaInstead}
              </button>
            ) : null}
          </>
        ) : left > 0 ? (
          <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={resend} disabled={busy} aria-busy={busy}>
            {busy ? t.sending : t.tryAgain}
          </button>
        ) : (
          <Link href={retryHref} className="btn btn-secondary btn-lg btn-block">
            {t.tryAgain}
          </Link>
        )}
        <Link href="/cart" className="text-link">
          {t.backCart}
        </Link>
        {note ? <p className="t-small t-muted">{note}</p> : null}
      </div>
    );
  }

  // ------------------------------------------------------------ waiting
  if (isCard) {
    return (
      <div className="pay-wait">
        <h1 className="t-h1">{t.finishingCard}</h1>
        <div className="pay-prompt">
          <div className="card-wait-art" aria-hidden="true">
            {icons.card}
          </div>
          <div className="pay-copy">
            <h2 className="t-h3">{t.waitingProvider}</h2>
            <p className="t-small t-body2">{t.cardFor.replace("{amount}", `KES ${KES.format(total)}`).replace("{number}", number)}</p>
            <div className="hold-row">
              <span>{t.held}</span>
              <strong aria-live="off">
                {mm}:{ss}
              </strong>
            </div>
            <div className="hold-track" role="progressbar" aria-label={t.holdLeft} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((left / totalMs) * 100)}>
              <span style={{ transform: `scaleX(${Math.min(1, left / totalMs)})` }} />
            </div>
            {s.payment?.checkoutUrl ? (
              <a className="text-link link-plain" href={s.payment.checkoutUrl}>
                {t.backCardPage}
              </a>
            ) : null}
            {mpesaOn ? (
              <button type="button" className="text-link link-plain" onClick={resend} disabled={busy} aria-busy={busy}>
                {busy ? t.sending : t.mpesaInstead}
              </button>
            ) : null}
            {note ? <p className="t-small t-muted" role="status">{note}</p> : null}
          </div>
        </div>
        <p className="notice notice-info">
          {icons.shield}
          <span>{t.cardSafe}</span>
        </p>
      </div>
    );
  }

  return (
    <div className="pay-wait">
      <h1 className="t-h1">{t.checkPhone}</h1>
      <div className="pay-prompt">
        <div className="phone-art" aria-hidden="true">
          <div className="phone-screen">
            <p>
              Do you want to pay Ksh {KES.format(total)}.00 to DEED TECHNOLOGIES? Account {account}.
            </p>
            <span className="pin-field">Enter M-PESA PIN · ••••</span>
            <span className="prompt-actions">
              <b>CANCEL</b>
              <b>SEND</b>
            </span>
          </div>
        </div>
        <div className="pay-copy">
          <h2 className="t-h3">{t.enterPin}</h2>
          <p className="t-small t-body2">
            {t.promptSent.replace("{amount}", `KES ${KES.format(total)}`).replace("{phone}", phoneMasked).replace("{account}", account)}
          </p>
          <div className="hold-row">
            <span>{t.held}</span>
            <strong aria-live="off">
              {mm}:{ss}
            </strong>
          </div>
          <div className="hold-track" role="progressbar" aria-label={t.holdLeft} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((left / totalMs) * 100)}>
            <span style={{ transform: `scaleX(${Math.min(1, left / totalMs)})` }} />
          </div>
          <p className="t-small t-muted">{t.runsOut}</p>
          {waiting ? (
            <button type="button" className="text-link link-plain" onClick={resend} disabled={busy || (s.payment?.resends ?? 0) >= 1} aria-busy={busy}>
              {(s.payment?.resends ?? 0) >= 1 ? t.promptAgain : busy ? t.sending : t.noPrompt}
            </button>
          ) : null}
          {note ? <p className="t-small t-muted" role="status">{note}</p> : null}
        </div>
      </div>
      <p className="notice notice-info">
        {icons.shield}
        <span>{t.safaricom}</span>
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
