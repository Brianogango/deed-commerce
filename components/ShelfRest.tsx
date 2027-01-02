"use client";

import { useEffect, useRef, useState } from "react";

import { type CardData, CardView } from "./CardView";

/**
 * The cards past the first screenful of a sideways row. They are drawn when the row comes near the screen, so a
 * page with ten rows opens with half the cards to build (§17). "Shop all" beside the title reaches them without
 * scripts.
 */
export function ShelfRest({ cards }: { cards: CardData[] }) {
  const mark = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    // The row, not this mark: the mark is past the row's edge, where it never counts as on screen.
    const row = mark.current?.parentElement;
    if (!row || near) return;
    const seen = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: "700px 0px" });
    seen.observe(row);
    return () => seen.disconnect();
  }, [near]);
  return near ? cards.map((c) => <CardView key={c.id} c={c} prefetch={false} />) : <span ref={mark} hidden />;
}
