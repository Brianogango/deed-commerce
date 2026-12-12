"use client";

import { type ReactNode, useEffect, useOptimistic, useRef, useState, useTransition } from "react";

import { checkoutQuantityAction } from "@/app/[lang]/checkout/actions";

import { Kes } from "./Kes";

export interface BasketLine {
  itemId: string;
  name: string;
  /** Grade, specs and serial for a renewed unit; upgrades and Care+ under it. */
  detail?: string;
  extras: string[];
  href: string;
  image: ReactNode;
  quantity: number;
  maxQuantity: number;
  /** A renewed unit: one serial, quantity fixed at 1 (it can still be removed). */
  unit: boolean;
  lineTotal: number;
}

interface Props {
  lines: BasketLine[];
  icons: { plus: ReactNode; minus: ReactNode; trash: ReactNode };
  t: { basket: string; more: string; fewer: string; remove: string; thisUnit: string; maxed: string; updating: string; qty: string };
}

type Change = { itemId: string; quantity: number };

/**
 * The order in checkout, editable in place: − and + change the quantity and the
 * totals count to the new amount; at one, − becomes remove. The change is saved
 * to the cart and the page re-renders with the prices the store calculates, so
 * the amount sent to Pay is never the browser's own sum. New lines slide in.
 */
export function CheckoutBasket({ lines, icons, t }: Props) {
  const [pending, start] = useTransition();
  const [leaving, setLeaving] = useState<string[]>([]);
  const [view, change] = useOptimistic(lines, (state: BasketLine[], c: Change) =>
    state.map((l) => (l.itemId === c.itemId ? { ...l, quantity: c.quantity, lineTotal: Math.round((l.lineTotal / l.quantity) * c.quantity) } : l)),
  );
  // Lines there when the page opened don't animate in; ones added later do.
  const seen = useRef<Set<string> | null>(null);
  seen.current ??= new Set(lines.map((l) => l.itemId));
  const fresh = lines.filter((l) => !seen.current!.has(l.itemId)).map((l) => l.itemId);
  useEffect(() => {
    // Marked seen once the slide-in has played, so a re-render meanwhile doesn't cut it short.
    const t = setTimeout(() => lines.forEach((l) => seen.current!.add(l.itemId)), 1200);
    return () => clearTimeout(t);
  }, [lines]);

  const set = (l: BasketLine, quantity: number) => {
    if (quantity <= 0) {
      // Let the line fold away first, then save.
      setLeaving((x) => [...x, l.itemId]);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => start(() => checkoutQuantityAction(l.itemId, 0)), reduced ? 0 : 240);
      return;
    }
    start(async () => {
      change({ itemId: l.itemId, quantity });
      await checkoutQuantityAction(l.itemId, quantity);
    });
  };

  return (
    <div className="basket" aria-busy={pending}>
      <ul className="basket-lines" aria-label={t.basket}>
        {view.map((l) => {
          const name = l.name;
          return (
            <li key={l.itemId} className={`basket-line${fresh.includes(l.itemId) ? " is-new" : ""}${leaving.includes(l.itemId) ? " is-leaving" : ""}`}>
              <div className="basket-line-inner">
                <a href={l.href} className="mini-well" tabIndex={-1} aria-hidden="true">
                  {l.image}
                </a>
                <div className="basket-text">
                  <a href={l.href} className="basket-name">
                    {name}
                  </a>
                  {l.detail ? <span className="t-small t-muted">{l.detail}</span> : null}
                  {l.extras.map((x) => (
                    <span key={x} className="t-small t-muted">
                      + {x}
                    </span>
                  ))}
                  <div className="basket-controls">
                    {l.unit ? (
                      <>
                        <span className="t-small t-muted">{t.thisUnit}</span>
                        <button type="button" className="basket-remove" onClick={() => set(l, 0)} aria-label={t.remove.replace("{name}", name)}>
                          {icons.trash}
                        </button>
                      </>
                    ) : (
                      <div className="qty-pill" role="group" aria-label={`${t.qty}: ${name}`}>
                        <button type="button" onClick={() => set(l, l.quantity - 1)} aria-label={l.quantity === 1 ? t.remove.replace("{name}", name) : t.fewer.replace("{name}", name)}>
                          {l.quantity === 1 ? icons.trash : icons.minus}
                        </button>
                        <span className="qty-value" key={l.quantity} aria-live="polite">
                          {l.quantity}
                        </span>
                        <button type="button" onClick={() => set(l, l.quantity + 1)} disabled={l.quantity >= l.maxQuantity} aria-label={t.more.replace("{name}", name)} title={l.quantity >= l.maxQuantity ? t.maxed : undefined}>
                          {icons.plus}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <Kes value={l.lineTotal} className="basket-price" />
              </div>
            </li>
          );
        })}
      </ul>
      {pending ? (
        <p className="basket-updating t-small t-muted" role="status">
          {t.updating}
        </p>
      ) : null}
    </div>
  );
}
