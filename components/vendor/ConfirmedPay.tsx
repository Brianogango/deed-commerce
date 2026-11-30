"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { retryCardAction } from "@/app/[lang]/checkout/actions";
import { cancelReservationAction, mockVendorAction, payConfirmedAction } from "@/app/[lang]/reserve/actions";

export function PayConfirmedButton({ number, label }: { number: string; label: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={pending} onClick={() => start(async () => setMsg((await payConfirmedAction(number))?.message ?? null))}>
        {pending ? "Sending the prompt…" : label}
      </button>
      {msg ? (
        <p className="notice notice-error" role="alert">
          {msg}
        </p>
      ) : null}
    </>
  );
}

/** Card through the provider's hosted page (§6); same confirmed-price window. */
export function PayByCardButton({ number }: { number: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn btn-outline btn-lg btn-block"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await retryCardAction(number);
            if (r.ok && r.url) window.location.assign(r.url);
            else setMsg(r.message ?? "We couldn't open the card page.");
          })
        }
      >
        {pending ? "Opening the card page…" : "Pay by card (Visa · Mastercard)"}
      </button>
      {msg ? (
        <p className="notice notice-error" role="alert">
          {msg}
        </p>
      ) : null}
    </>
  );
}

export function CancelReservationButton({ number }: { number: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="text-link link-plain" disabled={pending} onClick={() => start(() => cancelReservationAction(number))}>
      {pending ? "Cancelling…" : "Cancel reservation ›"}
    </button>
  );
}

export function MockVendor({ number }: { number: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (o: "available" | "unavailable") =>
    start(async () => {
      await mockVendorAction(number, o);
      router.refresh();
    });
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: play the partner (mock ERP)</strong>
      <div className="chips">
        <button type="button" className="chip chip-sm" disabled={pending} onClick={() => run("available")}>
          Partner confirms
        </button>
        <button type="button" className="chip chip-sm" disabled={pending} onClick={() => run("unavailable")}>
          Partner doesn&apos;t have it
        </button>
      </div>
    </div>
  );
}
