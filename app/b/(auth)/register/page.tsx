import Link from "next/link";

import { site } from "@/lib/site";
import { cookies } from "next/headers";

import { RegisterForm } from "@/components/business/AuthForms";
import { RegisterAside } from "@/components/business/RegisterAside";
import { pendingSignup } from "@/lib/business/signup";

/**
 * Register your organisation (A1.14): company first (looked up in Deed's records), then you, then your phone.
 * Coming back from the phone step keeps what was filled in (all but the password).
 */
export default async function RegisterPage({ searchParams }: PageProps<"/b/register">) {
  const sp = await searchParams;
  const signup = await pendingSignup((await cookies()).get("deed_biz_signup")?.value);
  const d = signup?.details;
  const initial = d ? { name: d.name, kraPin: d.kraPin, registrationNumber: d.registrationNumber, address: d.address, person: d.person, title: d.title, email: d.email, phone: d.phone.replace(/^\+254/, "0") } : undefined;
  return (
    <div className="reg-layout">
      <RegisterAside />
      <div className="reg-card stack-3">
        <RegisterForm initial={initial} startAt={initial ? (sp.step === "1" ? 1 : 2) : 1} />
        <p className="t-small t-muted">
          Already registered? <Link href="/b/sign-in">Sign in</Link>. Shopping for yourself? That is a separate, personal account: <a href={`${site.url}/sign-in`}>sign in on the store</a>.
        </p>
      </div>
    </div>
  );
}
