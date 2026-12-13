import { redirect } from "next/navigation";

import { signOutBusiness } from "@/app/b/auth-actions";
import { BackupCodeEntry, CodeEntry } from "@/components/business/AuthForms";
import { safeNext } from "@/lib/auth/request";
import { getBizSession } from "@/lib/business/session";
import { site } from "@/lib/site";

export default async function VerifyPage({ searchParams }: PageProps<"/b/security/verify">) {
  const next = safeNext((await searchParams).next, "/b");
  const s = await getBizSession();
  if (!s) redirect("/b/sign-in");
  if (!s.user.totpEnabledAt) redirect(`/b/security/setup?next=${encodeURIComponent(next)}`);
  if (s.mfaVerifiedAt) redirect(next);
  return (
    <div className="auth-card">
      <h1 className="t-h2">One more step</h1>
      <p className="t-small t-body2">
        Your password is right. To finish signing in as {s.user.name} ({s.user.email}), open your authenticator app and enter the code for Deed Business.
      </p>
      <CodeEntry kind="verify" next={next} />
      <details className="stack-3">
        <summary className="t-small">Don&apos;t have your phone? Use a backup code</summary>
        <BackupCodeEntry next={next} />
      </details>
      <p className="t-small t-muted">
        No backup codes either? Ask your company&apos;s administrator to reset your authenticator from Users and rules. If you are the administrator, or nobody else can, call Deed on{" "}
        <a href={`tel:+${site.whatsapp}`}>{site.phoneDisplay}</a>: after checking it&apos;s you, we reset it. You then sign in with your password and set up a new one.
      </p>
      {/* Half signed in until the code is entered: a way out, so nobody is stuck on this page. */}
      <form action={signOutBusiness}>
        <button type="submit" className="text-link link-plain t-small">
          Not you, or want to use another account? Sign out
        </button>
      </form>
    </div>
  );
}
