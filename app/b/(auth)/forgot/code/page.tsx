import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ResetCodeForm } from "@/components/business/AuthForms";
import { db } from "@/lib/db";
import { devLastEmailCode } from "@/lib/email";
import { devLastCode } from "@/lib/sms";
import { SignInAside } from "@/components/business/RegisterAside";

/** Forgot password, step 2. The page never says whether the email has an account. */
export default async function ForgotCodePage() {
  const email = (await cookies()).get("deed_biz_reset")?.value;
  if (!email) redirect("/b/forgot");
  let dev: string | undefined;
  if (process.env.SITE_ENV !== "production") {
    const u = await db.businessUser.findUnique({ where: { email }, select: { phone: true } });
    dev = devLastEmailCode(email) ?? (u?.phone ? devLastCode(u.phone) : undefined);
  }
  return (
    <div className="reg-layout">
      <SignInAside />
      <div className="reg-card stack-3">
        <Link href="/b/forgot" className="back-link" style={{ marginTop: 0 }}>
          ‹ Use another email
        </Link>
        <h2 className="t-h2">Enter the code</h2>
        <p className="t-small t-muted">If {email} has an account, we&apos;ve emailed it a code, and texted the same kind of code to its mobile number if one is on file. Either works. Codes expire in 10 minutes.</p>
        <ResetCodeForm />
        <p className="t-small t-muted">
          Nothing arrived? Check your spam folder, <Link href="/b/forgot">send another</Link>, or ask your administrator for a reset link.
        </p>
        {dev ? <p className="t-small t-muted">Test site: the code is {dev}</p> : null}
      </div>
    </div>
  );
}
