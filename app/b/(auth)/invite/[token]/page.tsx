import { InviteForm } from "@/components/business/AuthForms";
import { hashToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { getBizSession } from "@/lib/business/session";
import { signOutForInvite } from "@/app/b/auth-actions";
import { InviteAside } from "@/components/business/RegisterAside";

export default async function InvitePage({ params }: PageProps<"/b/invite/[token]">) {
  const { token } = await params;
  const [invite, current] = await Promise.all([db.businessInvite.findUnique({ where: { tokenHash: hashToken(token) }, include: { organisation: true } }), getBizSession()]);
  const valid = invite && !invite.acceptedAt && invite.expiresAt.getTime() > Date.now();
  return (
    <div className="reg-layout">
      <InviteAside />
      <div className="reg-card stack-3">
        <h2 className="t-h2">{valid ? `Join ${invite.organisation.name}` : "This invite has expired"}</h2>
        {!valid ? (
          <p className="t-body2">Ask your organisation&apos;s administrator to send a new one.</p>
        ) : current ? (
          // Joining while signed in would swap this browser to the new account without saying so.
          <form action={signOutForInvite} className="stack-3">
            <input type="hidden" name="token" value={token} />
            <p className="notice notice-warning" role="status">
              You&apos;re signed in as {current.user.name} ({current.user.email}). This invite is for {invite.email}. Sign out first to accept it on this browser.
            </p>
            <button type="submit" className="btn btn-primary">
              Sign out and continue
            </button>
          </form>
        ) : (
          <InviteForm token={token} email={invite.email} />
        )}
      </div>
    </div>
  );
}
