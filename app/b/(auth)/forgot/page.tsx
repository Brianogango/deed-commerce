import Link from "next/link";

import { ForgotForm } from "@/components/business/AuthForms";
import { SignInAside } from "@/components/business/RegisterAside";

/** Forgot password (§9): an SMS code to the phone on the account. */
export default function ForgotPage() {
  return (
    <div className="reg-layout">
      <SignInAside />
      <div className="reg-card stack-3">
        <Link href="/b/sign-in" className="back-link" style={{ marginTop: 0 }}>
          ‹ Sign in
        </Link>
        <h2 className="t-h2">Reset your password</h2>
        <p className="t-small t-muted">We&apos;ll text a code to the mobile number on your account.</p>
        <ForgotForm />
        <p className="t-small t-muted">No phone on your account, or lost it? Ask your organisation&apos;s administrator for a reset link.</p>
      </div>
    </div>
  );
}
