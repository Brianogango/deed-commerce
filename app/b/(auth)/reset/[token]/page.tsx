import Link from "next/link";

import { ResetLinkForm } from "@/components/business/AuthForms";
import { resetLinkUser } from "@/lib/business/passwords";

/** A reset link an administrator made (valid 24 hours, once). */
export default async function ResetLinkPage({ params }: PageProps<"/b/reset/[token]">) {
  const { token } = await params;
  const r = await resetLinkUser(token);
  return (
    <div className="auth-card">
      <h1 className="t-h2">{r ? "Choose a new password" : "This link has expired"}</h1>
      {r ? (
        <>
          <p className="t-small t-muted">For {r.user.email}</p>
          <ResetLinkForm token={token} />
        </>
      ) : (
        <p className="t-body2">
          Reset links work once, for 24 hours. Ask your administrator for a new one, or <Link href="/b/forgot">reset by SMS</Link>.
        </p>
      )}
    </div>
  );
}
