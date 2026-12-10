import Link from "next/link";

import { ResetLinkForm } from "@/components/business/AuthForms";
import { resetLinkUser } from "@/lib/business/passwords";
import { SignInAside } from "@/components/business/RegisterAside";

/** A reset link an administrator made (valid 24 hours, once). */
export default async function ResetLinkPage({ params }: PageProps<"/b/reset/[token]">) {
  const { token } = await params;
  const r = await resetLinkUser(token);
  return (
    <div className="reg-layout">
      <SignInAside />
      <div className="reg-card stack-3">
        <h2 className="t-h2">{r ? "Choose a new password" : "This link has expired"}</h2>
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
    </div>
  );
}
