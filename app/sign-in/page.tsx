import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PhoneForm } from "@/components/auth/PhoneForm";
import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

/** Sign in or sign up with a phone number and a one-time code (A2.1, §9). */
export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next);
  return (
    <div className="container">
      <div className="auth-card">
        <h1 className="t-h2">Sign in or create an account</h1>
        <p className="t-small t-muted">Use the number you pay with. No password needed.</p>
        <PhoneForm next={next} />
        <p className="t-small t-muted">
          By continuing you accept the terms and <Link href="/privacy">privacy notice</Link>.
        </p>
        <Link href="/business" className="card auth-alt">
          <strong>Business account?</strong>
          <span className="t-small t-muted">Business sign-in with your work email arrives with the business portal. Get a business quote meanwhile.</span>
        </Link>
      </div>
    </div>
  );
}
