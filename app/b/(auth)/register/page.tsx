import Link from "next/link";

import { RegisterForm } from "@/components/business/AuthForms";
import { RegisterAside } from "@/components/business/RegisterAside";

/** Register your organisation (A1.14): company first (looked up in Deed's records), then you, then your phone. */
export default function RegisterPage() {
  return (
    <div className="reg-layout">
      <RegisterAside />
      <div className="reg-card stack-3">
        <RegisterForm />
        <p className="t-small t-muted">
          Already registered? <Link href="/b/sign-in">Sign in</Link>. Shopping for yourself? <Link href="/sign-in">Use your phone</Link>.
        </p>
      </div>
    </div>
  );
}
