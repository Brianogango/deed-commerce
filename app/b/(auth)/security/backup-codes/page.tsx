import Link from "next/link";
import { redirect } from "next/navigation";

import { finishBackupCodes } from "@/app/b/auth-actions";
import { CopyCodes } from "@/components/business/CopyCodes";
import { safeNext } from "@/lib/auth/request";
import { pendingBackupCodes } from "@/lib/business/backup-codes";
import { getBizSession } from "@/lib/business/session";

/** Backup codes, shown once: right after the authenticator is turned on, or renewed from My profile. */
export default async function BackupCodesPage({ searchParams }: PageProps<"/b/security/backup-codes">) {
  const next = safeNext((await searchParams).next, "/b");
  const s = await getBizSession();
  if (!s) redirect("/b/sign-in");
  const codes = await pendingBackupCodes(s.user.id);
  if (!codes) {
    return (
      <div className="auth-card">
        <h1 className="t-h2">Backup codes</h1>
        <p className="t-body2">Backup codes are shown only once. If you didn&apos;t save them, make new ones from My profile.</p>
        <Link className="btn btn-secondary btn-block" href="/b/profile">
          Go to My profile
        </Link>
      </div>
    );
  }
  return (
    <div className="auth-card stack-3" style={{ maxWidth: 520 }}>
      <h1 className="t-h2">Save your backup codes</h1>
      <p className="t-small t-body2">
        If you lose your phone, sign in with one of these instead of the 6-digit code. Each works once. Keep them somewhere safe, away from your phone: a password manager or a printed copy.
      </p>
      <ol className="backup-codes" aria-label="Backup codes">
        {codes.map((c) => (
          <li key={c}>
            <code>{c}</code>
          </li>
        ))}
      </ol>
      <CopyCodes codes={codes} />
      <p className="t-small t-muted">We won&apos;t show these again. Making new codes from My profile replaces them.</p>
      <form action={finishBackupCodes}>
        <input type="hidden" name="next" value={next} />
        <button type="submit" className="btn btn-secondary btn-lg btn-block">
          I&apos;ve saved them
        </button>
      </form>
    </div>
  );
}
