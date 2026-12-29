"use client";

import { useEffect } from "react";

/**
 * Keeps the checkout address clean. The cart summary is a plain form that goes to /checkout, and the
 * promo code box inside it carries hidden fields of its own (how its Apply button works before the
 * page's script has loaded). Pressing Checkout used to send those along, so the address read
 * /checkout?get=pickup&code=&$ACTION_…. They are left out of that one submit; Apply and Remove are untouched.
 * (Without script the checkout page tidies its own address.)
 */
export function TidyCheckoutForm({ formId }: { formId: string }) {
  useEffect(() => {
    const form = document.getElementById(formId);
    if (!(form instanceof HTMLFormElement)) return;
    const extras = () => [...form.querySelectorAll<HTMLInputElement>('input[type="hidden"][name^="$ACTION"], input[name="code"]')];
    const onSubmit = (e: SubmitEvent) => {
      // The promo buttons post to their own actions and need their fields.
      if (e.submitter instanceof HTMLElement && e.submitter.hasAttribute("formaction")) return;
      for (const input of extras()) input.disabled = true;
    };
    // Coming back with the browser's Back button: the box works again.
    const onShow = () => {
      for (const input of extras()) input.disabled = false;
    };
    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onShow);
    return () => {
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onShow);
    };
  }, [formId]);
  return null;
}
