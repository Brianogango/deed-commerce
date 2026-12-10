import Link from "next/link";

import { RegisterForm } from "@/components/business/AuthForms";

export default function RegisterPage() {
  return (
    <div className="auth-card" style={{ maxWidth: 560 }}>
      <h1 className="t-h2">Register your organisation</h1>
      <p className="t-small t-muted">First orders are paid upfront; the credit application becomes available after your third paid order.</p>
      <RegisterForm />
      <p className="t-small t-muted">
        Already registered? <Link href="/b/sign-in">Sign in</Link>. Joining a colleague&apos;s account? Ask your administrator for an invite.
      </p>
    </div>
  );
}
