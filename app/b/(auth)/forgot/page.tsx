import Link from "next/link";

import { ForgotForm } from "@/components/business/AuthForms";

/** Forgot password (§9): an SMS code to the phone on the account. */
export default function ForgotPage() {
  return (
    <div className="auth-card">
      <Link href="/b/sign-in" className="back-link" style={{ marginTop: 0 }}>
        ‹ Sign in
      </Link>
      <h1 className="t-h2">Reset your password</h1>
      <p className="t-small t-muted">We&apos;ll text a code to the mobile number on your account.</p>
      <ForgotForm />
      <p className="t-small t-muted">No phone on your account, or lost it? Ask your organisation&apos;s administrator for a reset link.</p>
    </div>
  );
}
