"use client";

import { useLang } from "@/components/LangProvider";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const sw = useLang() === "sw";
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="container">
      <div className="state">
        <div className="state-mark warn" aria-hidden="true">
          !
        </div>
        <h1 className="t-h2">{sw ? "Ukurasa haukupakia" : "This page couldn’t load"}</h1>
        <p role="alert">{sw ? "Ikiwa ulijaribu kulipa, angalia ujumbe wa malipo kabla ya kujaribu tena." : "If you tried to pay, check for a payment confirmation before trying again."}</p>
        <button type="button" className="btn btn-secondary btn-block" onClick={reset}>{sw ? "Jaribu tena" : "Try again"}</button>
        <a href="/cart" className="text-link">{sw ? "Kikapu" : "View cart"}</a>
        <a href="/help" className="text-link">{sw ? "Pata usaidizi" : "Get help"}</a>
      </div>
    </div>
  );
}
