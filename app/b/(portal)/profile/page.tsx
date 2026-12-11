import Link from "next/link";

import { EmailForm, PasswordForm, ProfileForm } from "@/components/business/ProfileForms";
import { ROLE_LABEL, type Role } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import { nationalPhone } from "@/lib/phone";

/** My profile: name, phone, sign-in email, password and the authenticator (§9). */
export default async function ProfilePage() {
  const s = await requireBiz("/b/profile");
  const u = s.user;
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 6 }}>
        My profile
      </h1>
      <p className="t-small t-muted" style={{ marginBottom: 16 }}>
        {u.email} · {u.title ?? "No position"} · {u.roles.map((r) => ROLE_LABEL[r as Role] ?? r).join(", ")}. Your administrator changes your position and roles.
      </p>
      <div className="stack-3">
        <ProfileForm name={u.name} phone={u.phone ? nationalPhone(u.phone) : ""} />
        <EmailForm email={u.email} />
        <PasswordForm />
        <section className="card stack-3" style={{ padding: 18 }}>
          <h2 className="t-h3">Authenticator app</h2>
          {u.totpEnabledAt ? (
            <p className="t-body2">
              On since {u.totpEnabledAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}. Lost your phone? Ask your administrator to reset it from Users and rules.
            </p>
          ) : (
            <p className="t-body2">
              Not set up. Your role doesn&apos;t need one, but you can still turn it on. <Link href="/b/security/setup?next=/b/profile">Set up an authenticator</Link>
            </p>
          )}
        </section>
      </div>
    </>
  );
}
