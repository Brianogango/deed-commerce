import { redirect } from "next/navigation";

import { CodeEntry } from "@/components/business/AuthForms";
import { safeNext } from "@/lib/auth/request";
import { getBizSession } from "@/lib/business/session";

export default async function VerifyPage({ searchParams }: PageProps<"/b/security/verify">) {
  const next = safeNext((await searchParams).next, "/b");
  const s = await getBizSession();
  if (!s) redirect("/b/sign-in");
  if (!s.user.totpEnabledAt) redirect(`/b/security/setup?next=${encodeURIComponent(next)}`);
  if (s.mfaVerifiedAt) redirect(next);
  return (
    <div className="auth-card">
      <h1 className="t-h2">One more step</h1>
      <p className="t-small t-body2">Open your authenticator app and enter the code for Deed Business.</p>
      <CodeEntry kind="verify" next={next} />
      <p className="t-small t-muted">Lost your phone? Your administrator can reset your authenticator after checking it&apos;s you.</p>
    </div>
  );
}
