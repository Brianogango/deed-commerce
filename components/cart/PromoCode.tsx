"use client";

import { useActionState } from "react";

import { applyPromoAction, removePromoAction, type PromoState } from "@/app/[lang]/cart/actions";

interface Props {
  /** The code already applied and what it takes off, from the server. */
  applied?: { code: string; amountText: string } | null;
  /** A code that was applied but no longer works (ended, used up): why. */
  refused?: { code: string; message: string } | null;
  t: { label: string; placeholder: string; apply: string; applying: string; remove: string; applied: string; checked: string };
}

/**
 * The cart's promo code box. It sits inside the cart summary form, so its buttons post to their
 * own actions (formAction) instead of a nested form; the field rides along harmlessly to checkout.
 */
export function PromoCode({ applied, refused, t }: Props) {
  const [state, apply, pending] = useActionState<PromoState, FormData>(applyPromoAction, { status: "idle" });
  if (applied) {
    return (
      <div className="promo-applied" role="status">
        <span>
          <strong>{t.applied.replace("{code}", applied.code).replace("{amount}", applied.amountText)}</strong>
          <span className="t-small t-muted"> · {t.checked}</span>
        </span>
        <button type="submit" formAction={removePromoAction} formNoValidate className="link-btn">
          {t.remove}
        </button>
      </div>
    );
  }
  const error = state.status === "error" ? state.message : refused ? `${refused.code}: ${refused.message}` : undefined;
  return (
    <div className="promo-code">
      <label htmlFor="promo-code" className="t-small">
        {t.label}
      </label>
      <div className="promo-row">
        <input
          id="promo-code"
          name="code"
          className="input"
          placeholder={t.placeholder}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "promo-error" : undefined}
        />
        <button type="submit" formAction={apply} formNoValidate className="btn btn-outline" disabled={pending} aria-busy={pending}>
          {pending ? t.applying : t.apply}
        </button>
      </div>
      {error ? (
        <p id="promo-error" className="field-error t-small" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
