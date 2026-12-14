"use client";

import { type ReactNode, useEffect, useState } from "react";

import { Kes } from "@/components/checkout/Kes";

/**
 * The delivery fee the customer picked in the checkout form, shown in the order summary beside it.
 * The form announces its fee (`announceDeliveryFee`); until an area is picked the summary keeps its
 * "from KES …" line, then the fee and the full total replace it, so the summary and the Pay button agree.
 */
const EVENT = "deed:delivery-fee";
let last: number | null = null;

export function announceDeliveryFee(fee: number | null) {
  last = fee;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: fee }));
}

function useFee() {
  const [fee, setFee] = useState<number | null>(last);
  useEffect(() => {
    const on = (e: Event) => setFee((e as CustomEvent<number | null>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return fee;
}

/** "KES 250" once an area is picked; the "by area, from …" line before. */
export function ChosenDeliveryFee({ fallback }: { fallback: ReactNode }) {
  const fee = useFee();
  return fee === null ? <>{fallback}</> : <Kes value={fee} />;
}

/** The items plus the picked fee; "KES … + delivery" before an area is picked. */
export function ChosenDeliveryTotal({ items, fallback }: { items: number; fallback: ReactNode }) {
  const fee = useFee();
  return fee === null ? <>{fallback}</> : <Kes value={items + fee} />;
}
