import QRCode from "qrcode";
import { redirect } from "next/navigation";

import { CodeEntry } from "@/components/business/AuthForms";
import { safeNext } from "@/lib/auth/request";
import { newTotpSecret, otpauthUri } from "@/lib/business/crypto";
import { getBizSession } from "@/lib/business/session";

/**
 * Turn on the second factor (§9): mandatory for anyone who approves purchases
 * or spends company credit. Authenticator app; SMS is not accepted for approvers.
 */
export default async function SetupPage({ searchParams }: PageProps<"/b/security/setup">) {
  const next = safeNext((await searchParams).next, "/b");
  const s = await getBizSession();
  if (!s) redirect("/b/sign-in");
  if (s.user.totpEnabledAt) redirect(`/b/security/verify?next=${encodeURIComponent(next)}`);
  const secret = newTotpSecret();
  const qr = await QRCode.toString(otpauthUri(secret, s.user.email), { type: "svg", margin: 1, color: { dark: "#20164D", light: "#FFFFFF" } });
  return (
    <div className="auth-card" style={{ maxWidth: 520 }}>
      <h1 className="t-h2">Set up your authenticator app</h1>
      <p className="t-small t-body2">
        Because you can approve purchases or spend company credit, Deed Business needs a second step when you sign in. Use Google Authenticator, Microsoft Authenticator or any app that supports codes.
      </p>
      <CodeEntry kind="setup" next={next} secret={secret}>
        <div className="totp-setup">
          <span className="totp-qr" role="img" aria-label="QR code to add Deed Business to your authenticator app" dangerouslySetInnerHTML={{ __html: qr }} />
          <div>
            <p className="t-small">1. Scan this code in your app.</p>
            <p className="t-small t-muted">Can&apos;t scan? Enter this key:</p>
            <code className="totp-key" data-secret={secret}>
              {secret.match(/.{1,4}/g)!.join(" ")}
            </code>
            <p className="t-small" style={{ marginTop: 8 }}>
              2. Enter the 6-digit code it shows.
            </p>
          </div>
        </div>
      </CodeEntry>
    </div>
  );
}
