import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CodeForm } from "@/components/auth/CodeForm";
import { safeNext } from "@/lib/auth/request";
import { maskPhone } from "@/lib/auth/tokens";
import { devLastCode } from "@/lib/sms";

import { resendCode } from "../actions";

export const metadata: Metadata = { title: "Enter the code", robots: { index: false } };

export default async function CodePage({ searchParams }: PageProps<"/sign-in/code">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const phone = (await cookies()).get("deed_signin_phone")?.value;
  if (!phone) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const dev = devLastCode(phone);
  return (
    <div className="container">
      <div className="auth-card">
        <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="back-link" style={{ marginTop: 0 }}>
          ‹ Change number
        </Link>
        <h1 className="t-h2">Enter the code</h1>
        <p className="t-small t-muted">Sent by SMS to {maskPhone(phone)}</p>
        {sp.resent ? <p className="notice notice-success">We sent a new code. The old one no longer works.</p> : null}
        {sp.limited ? <p className="notice notice-warning">Too many codes for this number. Try again in a few minutes.</p> : null}
        <CodeForm next={next} />
        <form action={resendCode}>
          <input type="hidden" name="next" value={next} />
          <button type="submit" className="text-link" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}>
            Didn&apos;t get it? Send a new code ›
          </button>
        </form>
        {dev ? (
          <p className="dev-note" role="note">
            Test site, no SMS provider yet: your code is <strong>{dev}</strong>
          </p>
        ) : null}
      </div>
    </div>
  );
}
