import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { resendRegistrationCode } from "@/app/b/auth-actions";
import {
  RegisterSteps,
  RegistrationCodeForm,
} from "@/components/business/AuthForms";
import { RegisterAside } from "@/components/business/RegisterAside";
import { maskPhone } from "@/lib/auth/tokens";
import { pendingSignup } from "@/lib/business/signup";
import { devLastCode } from "@/lib/sms";

/** Register, step 2: confirm the applicant's phone (A1.14). */
export default async function RegisterVerifyPage({
  searchParams,
}: PageProps<"/b/register/verify">) {
  const sp = await searchParams;
  const signup = await pendingSignup(
    (await cookies()).get("deed_biz_signup")?.value,
  );
  if (!signup) redirect("/b/register");
  const { phone, name, confirmed } = signup.details;
  const dev = confirmed ? undefined : devLastCode(phone);
  return (
    <div className="reg-layout">
      <RegisterAside />
      <div className="reg-card stack-3">
        <RegisterSteps at={3} />
        <Link href="/b/register" className="back-link" style={{ marginTop: 0 }}>
          ‹ Change details
        </Link>
        <h2 className="t-h2">Confirm your phone</h2>
        <p className="t-small t-muted">
          For {name}. We sent a code to {maskPhone(phone)}.
        </p>
        {sp.resent ? (
          <p className="notice notice-success">We sent a new code.</p>
        ) : null}
        {sp.limited ? (
          <p className="notice notice-warning">
            We&apos;ve sent several codes to this phone. Wait a few minutes
            before asking again.
          </p>
        ) : null}
        <RegistrationCodeForm confirmed={Boolean(confirmed)} />
        {confirmed ? null : (
          <form action={resendRegistrationCode}>
            <button type="submit" className="link-btn">
              Send a new code
            </button>
          </form>
        )}
        {dev ? (
          <p className="t-small t-muted">Test site: the code is {dev}</p>
        ) : null}
      </div>
    </div>
  );
}
