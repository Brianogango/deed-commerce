import type { Metadata } from "next";

import { VerifyForm } from "@/components/auth/VerifyForm";
import { safeNext } from "@/lib/auth/request";
import { requireSession } from "@/lib/auth/session";

import { continueWithoutHistory } from "../actions";

export const metadata: Metadata = { title: "One more check", robots: { index: false } };

/**
 * Recycled phone numbers (§9). Safaricom reassigns inactive numbers, so after a
 * long gap we show only the first name until a second check passes.
 */
export default async function VerifyPage({ searchParams }: PageProps<"/[lang]/account/verify">) {
  const next = safeNext((await searchParams).next);
  const session = await requireSession(`/account/verify?next=${encodeURIComponent(next)}`);
  return (
    <div className="container">
      <div className="auth-card">
        <h1 className="t-h2">{session.customer.firstName ? `Welcome back, ${session.customer.firstName}` : "Welcome back"}</h1>
        <p className="t-small t-body2">
          It&apos;s been a while since this number was used with Deed. Phone numbers are sometimes passed on to someone new, so before we show addresses, orders or warranties, please confirm one thing.
        </p>
        <VerifyForm next={next} />
        <form action={continueWithoutHistory}>
          <input type="hidden" name="next" value={next} />
          <button type="submit" className="text-link link-plain">
            Shop without my history for now ›
          </button>
        </form>
        <p className="t-small t-muted">New owner of this number? Shop as normal; Deed staff can move warranties to a new number after checking ID.</p>
      </div>
    </div>
  );
}
