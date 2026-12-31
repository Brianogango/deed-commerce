"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { retryCardAction } from "@/app/[lang]/checkout/actions";
import { cancelReservationAction, mockVendorAction, payConfirmedAction } from "@/app/[lang]/reserve/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: { sending: "Sending the prompt…", cardFailed: "We couldn't open the card page.", opening: "Opening the card page…", card: "Pay by card (Visa · Mastercard)", cancelling: "Cancelling…", cancel: "Cancel reservation ›" },
  sw: { sending: "Tunatuma ombi la malipo…", cardFailed: "Hatukuweza kufungua ukurasa wa kadi.", opening: "Tunafungua ukurasa wa kadi…", card: "Lipa kwa kadi (Visa · Mastercard)", cancelling: "Inasitisha…", cancel: "Sitisha uwekaji ›" },
});

export function PayConfirmedButton({ number, label }: { number: string; label: string }) {
  const t = T[useLang()];
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={pending} aria-busy={pending} onClick={() => start(async () => setMsg((await payConfirmedAction(number))?.message ?? null))}>
        {pending ? t.sending : label}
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
export function PayByCardButton({ number, label }: { number: string; label?: string }) {
  const t = T[useLang()];
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={`btn ${label ? "btn-primary" : "btn-outline"} btn-lg btn-block`}
        disabled={pending} aria-busy={pending}
        onClick={() =>
          start(async () => {
            const r = await retryCardAction(number);
            if (r.ok && r.url) window.location.assign(r.url);
            else setMsg(r.message ?? t.cardFailed);
          })
        }
      >
        {pending ? t.opening : (label ?? t.card)}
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
  const t = T[useLang()];
  const [pending, start] = useTransition();
  return (
    <button type="button" className="text-link link-plain" disabled={pending} aria-busy={pending} onClick={() => start(() => cancelReservationAction(number))}>
      {pending ? t.cancelling : t.cancel}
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
        <button type="button" className="chip chip-sm" disabled={pending} aria-busy={pending} onClick={() => run("available")}>
          Partner confirms
        </button>
        <button type="button" className="chip chip-sm" disabled={pending} aria-busy={pending} onClick={() => run("unavailable")}>
          Partner doesn&apos;t have it
        </button>
      </div>
    </div>
  );
}
