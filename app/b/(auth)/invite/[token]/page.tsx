import { InviteForm } from "@/components/business/AuthForms";
import { hashToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { InviteAside } from "@/components/business/RegisterAside";

export default async function InvitePage({ params }: PageProps<"/b/invite/[token]">) {
  const { token } = await params;
  const invite = await db.businessInvite.findUnique({ where: { tokenHash: hashToken(token) }, include: { organisation: true } });
  const valid = invite && !invite.acceptedAt && invite.expiresAt.getTime() > Date.now();
  return (
    <div className="reg-layout">
      <InviteAside />
      <div className="reg-card stack-3">
        <h2 className="t-h2">{valid ? `Join ${invite.organisation.name}` : "This invite has expired"}</h2>
        {valid ? <InviteForm token={token} email={invite.email} /> : <p className="t-body2">Ask your organisation&apos;s administrator to send a new one.</p>}
      </div>
    </div>
  );
}
