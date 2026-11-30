"use client";

import { type ReactNode, useRef, useState, useTransition } from "react";

import { quickAddAction } from "@/app/[lang]/cart/actions";
import { useLang } from "@/components/LangProvider";

/**
 * Quick add on a product card (§14.4). Motion (§14.5): the picture travels in
 * a 450 ms arc into the cart, shrinking to 15%, and the count rolls up. No
 * toast: the cart already says it happened. Reduced motion: no flight.
 */
export function QuickAdd({ productId, name, cartIcon, doneIcon }: { productId: string; name: string; cartIcon: ReactNode; doneIcon: ReactNode }) {
  const sw = useLang() === "sw";
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const btn = useRef<HTMLButtonElement>(null);

  const fly = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const card = btn.current?.closest(".product-card");
    const source = card?.querySelector(".well img, .well .ph") as HTMLElement | null;
    const targets = [...document.querySelectorAll<HTMLElement>(".nav-cart, .tab-icon")].filter((el) => el.offsetParent !== null);
    const target = targets[0];
    if (!source || !target) return;
    const a = source.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const clone = source.cloneNode(true) as HTMLElement;
    Object.assign(clone.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, zIndex: "80", pointerEvents: "none", margin: "0" });
    document.body.appendChild(clone);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    clone
      .animate(
        [
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 120}px) scale(0.5)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.15)`, opacity: 0.4 },
        ],
        { duration: 450, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
      )
      .finished.finally(() => clone.remove());
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`quick${state === "done" ? " is-done" : ""}`}
        aria-label={sw ? (state === "done" ? `${name} imeongezwa kwenye kikapu` : `Ongeza ${name} kwenye kikapu`) : state === "done" ? `${name} added to cart` : `Add ${name} to cart`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await quickAddAction(productId);
            if (r.status === "added") {
              fly();
              setState("done");
              window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: r.count } }));
              setTimeout(() => setState("idle"), 1800);
            } else {
              setState("error");
              setMessage(r.message ?? "Couldn't add that.");
            }
          })
        }
      >
        {state === "done" ? doneIcon : cartIcon}
      </button>
      {state === "error" ? (
        <span className="quick-error" role="alert">
          {message}
        </span>
      ) : null}
    </>
  );
}
