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
    const card = btn.current?.closest(".product-card");
    void import("@/lib/fly").then(({ flyToCart }) => flyToCart(card?.querySelector(".well img, .well .ph") as HTMLElement | null)).catch(() => {});
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`quick${state === "done" ? " is-done" : ""}`}
        aria-label={sw ? (state === "done" ? `${name} imeongezwa kwenye kikapu` : `Ongeza ${name} kwenye kikapu`) : state === "done" ? `${name} added to cart` : `Add ${name} to cart`}
        disabled={pending} aria-busy={pending}
        onClick={() =>
          start(async () => {
            const r = await quickAddAction(productId);
            if (r.status === "added") {
              fly();
              setState("done");
              window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: r.count, added: [productId] } }));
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
