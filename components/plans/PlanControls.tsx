"use client";

import { shopRules } from "@/lib/shop-rules";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { cancelPlanAction, mockPriceAction, mockTopUpAction, planStatus, topUpAction } from "@/app/[lang]/account/lipa-pole-pole/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    checkPhone: "Check your phone and enter your M-Pesa PIN. The account number is your plan number.",
    topUp: "Top up (KES)",
    checkingPage: "We're checking your payment with Pesapal. This page updates by itself, usually within a minute.",
    payAgain: "Didn't finish paying? Start again",
    sending: "Sending the prompt…",
    openingPage: "Opening the payment page…",
    pay: (a: string) => `Pay KES ${a} now`,
    cancelling: "Cancelling…",
    yesCancel: "Yes, cancel and refund",
    keep: "Keep saving",
    cancel: "Cancel and refund",
  },
  sw: {
    checkPhone: "Angalia simu yako na uweke PIN yako ya M-Pesa. Namba ya akaunti ni namba ya mpango wako.",
    topUp: "Ongeza (KES)",
    checkingPage: "Tunathibitisha malipo yako na Pesapal. Ukurasa huu hujisasisha wenyewe, kwa kawaida ndani ya dakika moja.",
    payAgain: "Hukumaliza kulipa? Anza tena",
    sending: "Tunatuma ombi la malipo…",
    openingPage: "Tunafungua ukurasa wa malipo…",
    pay: (a: string) => `Lipa KES ${a} sasa`,
    cancelling: "Inasitisha…",
    yesCancel: "Ndiyo, sitisha na urejeshe pesa",
    keep: "Endelea kuweka akiba",
    cancel: "Sitisha na urejeshewe pesa",
  },
});

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** `onPage`: paid on Pesapal's page (no M-Pesa prompts from the ERP), so the button leads there and back. */
export function TopUp({ id, suggested, max, pending, onPage = false }: { id: string; suggested: number; max: number; pending: boolean; onPage?: boolean }) {
  const t = T[useLang()];
  const [amount, setAmount] = useState(String(Math.min(suggested, max)));
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const router = useRouter();

  // While a prompt is out, refresh until the ERP books it.
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(async () => {
      const s = await planStatus(id);
      if (s && !s.pending) router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [pending, id, router]);

  if (pending && !again) {
    return (
      <div className="stack-3">
        <p className="notice notice-info" role="status">
          {onPage ? t.checkingPage : t.checkPhone}
        </p>
        {onPage ? (
          <button type="button" className="text-link link-plain" onClick={() => setAgain(true)}>
            {t.payAgain}
          </button>
        ) : null}
      </div>
    );
  }
  const value = Number(amount) || 0;
  return (
    <div className="stack-3">
      <div className="field">
        <label htmlFor="topup">{t.topUp}</label>
        <input id="topup" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
      </div>
      <button
        type="button"
        className="btn btn-primary btn-lg btn-block"
        disabled={busy || value < Math.min(shopRules().minTopUp, suggested, max)} aria-busy={busy}
        onClick={() =>
          start(async () => {
            const r = await topUpAction(id, value);
            if (r.url) return void window.location.assign(r.url);
            setMsg(r.error ?? null);
            router.refresh();
          })
        }
      >
        {busy ? (onPage ? t.openingPage : t.sending) : t.pay(KES.format(value))}
      </button>
      {msg ? <p className="error" style={{ color: "var(--error)" }}>{msg}</p> : null}
    </div>
  );
}

export function CancelPlan({ id }: { id: string }) {
  const t = T[useLang()];
  const [confirm, setConfirm] = useState(false);
  const [busy, start] = useTransition();
  return confirm ? (
    <span className="action-row">
      <button type="button" className="btn btn-danger btn-sm" disabled={busy} aria-busy={busy} onClick={() => start(() => cancelPlanAction(id))}>
        {busy ? t.cancelling : t.yesCancel}
      </button>
      <button type="button" className="text-link link-plain" onClick={() => setConfirm(false)}>
        {t.keep}
      </button>
    </span>
  ) : (
    <button type="button" className="text-link link-plain" onClick={() => setConfirm(true)}>
      {t.cancel}
    </button>
  );
}

export function MockPlan({ id, pending }: { id: string; pending: boolean }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<void>) =>
    start(async () => {
      await fn();
      router.refresh();
    });
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: play the customer&apos;s phone and the ERP (mock)</strong>
      <div className="chips">
        {pending ? (
          <>
            <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => run(() => mockTopUpAction(id, "booked"))}>
              Enter PIN (pay)
            </button>
            <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => run(() => mockTopUpAction(id, "cancelled"))}>
              Cancel prompt
            </button>
          </>
        ) : null}
        <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => run(() => mockPriceAction(id, -2500))}>
          Price drops KES 2,500
        </button>
        <button type="button" className="chip chip-sm" disabled={busy} aria-busy={busy} onClick={() => run(() => mockPriceAction(id, 2000))}>
          Price rises KES 2,000
        </button>
      </div>
    </div>
  );
}
