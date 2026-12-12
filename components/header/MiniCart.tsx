"use client";

import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";

const Panel = lazy(() => import("./MiniCartPanel"));

/**
 * "Added to your cart" (A1.8): after any add, a panel shows what went in, the cart total and the
 * way to checkout, so the shopper knows it worked without leaving the page. It opens on the
 * deed:cart event every Add button sends (the assistant's adds stay quiet: the chat says so itself).
 * Only this listener ships with every page (§17 speed budget); the panel loads on the first add.
 */
export function MiniCart({ icons }: { icons: { check: ReactNode; close: ReactNode } }) {
  const [first, setFirst] = useState<string[] | null>(null);
  useEffect(() => {
    if (first) return;
    const onAdd = (e: Event) => {
      const detail = (e as CustomEvent<{ added?: string[]; quiet?: boolean }>).detail ?? {};
      if (!detail.quiet) setFirst(detail.added ?? []);
    };
    window.addEventListener("deed:cart", onAdd);
    return () => window.removeEventListener("deed:cart", onAdd);
  }, [first]);
  if (!first) return null;
  return (
    <Suspense fallback={null}>
      <Panel icons={icons} first={first} />
    </Suspense>
  );
}
