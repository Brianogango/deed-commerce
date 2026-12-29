"use client";

import { useState, useTransition } from "react";

import { newCollectionCodeAction } from "@/app/[lang]/orders/actions";

export function NewCodeButton({ number, t }: { number: string; t?: { sent: string; sending: string; lost: string } }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="text-link link-plain"
      disabled={pending || done} aria-busy={pending}
      onClick={() =>
        start(async () => {
          const r = await newCollectionCodeAction(number);
          setDone(r.ok);
        })
      }
    >
      {done ? (t?.sent ?? "New code sent by SMS. The old one no longer works.") : pending ? (t?.sending ?? "Sending…") : (t?.lost ?? "Lost the SMS? Send a new code ›")}
    </button>
  );
}
