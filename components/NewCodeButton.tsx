"use client";

import { useState, useTransition } from "react";

import { newCollectionCodeAction } from "@/app/orders/actions";

export function NewCodeButton({ number }: { number: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="text-link link-plain"
      disabled={pending || done}
      onClick={() =>
        start(async () => {
          const r = await newCollectionCodeAction(number);
          setDone(r.ok);
        })
      }
    >
      {done ? "New code sent by SMS. The old one no longer works." : pending ? "Sending…" : "Lost the SMS? Send a new code ›"}
    </button>
  );
}
