"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { cancelPlanAction, mockPriceAction, mockTopUpAction, planStatus, topUpAction } from "@/app/[lang]/account/lipa-pole-pole/actions";

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

export function TopUp({ id, suggested, max, pending }: { id: string; suggested: number; max: number; pending: boolean }) {
  const [amount, setAmount] = useState(String(Math.min(suggested, max)));
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();

  // While a prompt is out, refresh until the ERP books it.
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(async () => {
      const s = await planStatus(id);
      if (s && !s.pending) router.refresh();
    }, 3000);
    return () => clearInterval(t);
  }, [pending, id, router]);

  if (pending) {
    return (
      <p className="notice notice-info" role="status">
        Check your phone and enter your M-Pesa PIN. The account number is your plan number.
      </p>
    );
  }
  const value = Number(amount) || 0;
  return (
    <div className="stack-3">
      <div className="field">
        <label htmlFor="topup">Top up (KES)</label>
        <input id="topup" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
      </div>
      <button
        type="button"
        className="btn btn-primary btn-lg btn-block"
        disabled={busy || value < 500}
        onClick={() =>
          start(async () => {
            const r = await topUpAction(id, value);
            setMsg(r.error ?? null);
            router.refresh();
          })
        }
      >
        {busy ? "Sending the prompt…" : `Pay KES ${KES.format(value)} now`}
      </button>
      {msg ? <p className="error" style={{ color: "var(--error)" }}>{msg}</p> : null}
    </div>
  );
}

export function CancelPlan({ id }: { id: string }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, start] = useTransition();
  return confirm ? (
    <span className="action-row">
      <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => start(() => cancelPlanAction(id))}>
        {busy ? "Cancelling…" : "Yes, cancel and refund"}
      </button>
      <button type="button" className="text-link link-plain" onClick={() => setConfirm(false)}>
        Keep saving
      </button>
    </span>
  ) : (
    <button type="button" className="text-link link-plain" onClick={() => setConfirm(true)}>
      Cancel and refund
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
            <button type="button" className="chip chip-sm" disabled={busy} onClick={() => run(() => mockTopUpAction(id, "booked"))}>
              Enter PIN (pay)
            </button>
            <button type="button" className="chip chip-sm" disabled={busy} onClick={() => run(() => mockTopUpAction(id, "cancelled"))}>
              Cancel prompt
            </button>
          </>
        ) : null}
        <button type="button" className="chip chip-sm" disabled={busy} onClick={() => run(() => mockPriceAction(id, -2500))}>
          Price drops KES 2,500
        </button>
        <button type="button" className="chip chip-sm" disabled={busy} onClick={() => run(() => mockPriceAction(id, 2000))}>
          Price rises KES 2,000
        </button>
      </div>
    </div>
  );
}
