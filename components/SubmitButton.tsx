"use client";

import { type ComponentProps, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

import { notify } from "@/lib/notify";

/**
 * The submit button of a form that runs a server action. While the action runs it is
 * busy (a spinner, and a second press does nothing), so a slow connection never looks
 * like a dead button. `done` is said in a notice once the action has finished, for
 * actions whose result is easy to miss ("Address removed"). Works without script as a
 * plain submit button.
 */
export function SubmitButton({ done, disabled, children, ...button }: ComponentProps<"button"> & { done?: string }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending && done) notify.ok(done);
    was.current = pending;
  }, [pending, done]);
  // A row that the action removes takes this button with it before "pending" ends.
  useEffect(
    () => () => {
      if (was.current && done) notify.ok(done);
    },
    [done],
  );
  return (
    <button type="submit" {...button} disabled={disabled || pending} aria-busy={pending || undefined}>
      {children}
    </button>
  );
}
