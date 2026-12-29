import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CodeForm } from "@/components/auth/CodeForm";
import { safeNext } from "@/lib/auth/request";
import { devLastEmailCode, maskEmail } from "@/lib/email";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

import { checkEmailCode } from "../../actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in/email/code">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.auth.codeTitle, ...pageMeta(lang, "/sign-in/email/code"), robots: { index: false } };
}

export default async function EmailCodePage({ params, searchParams }: PageProps<"/[lang]/sign-in/email/code">) {
  const { t: d } = await pageLang(params);
  const t = d.auth;
  const next = safeNext((await searchParams).next);
  const email = (await cookies()).get("deed_signin_email")?.value;
  if (!email) redirect(`/sign-in/email?next=${encodeURIComponent(next)}`);
  const dev = devLastEmailCode(email);
  return (
    <div className="container">
      <div className="auth-card">
        <Link href={`/sign-in/email?next=${encodeURIComponent(next)}`} className="back-link" style={{ marginTop: 0 }}>
          {t.changeEmail}
        </Link>
        <h1 className="t-h2">{t.codeTitle}</h1>
        <p className="t-small t-muted">{t.emailSentTo(maskEmail(email))}</p>
        <CodeForm next={next} action={checkEmailCode} t={{ sixDigit: t.sixDigit, digit: t.digit, checking: t.checking, continue: t.continue }} />
        {dev ? (
          <p className="dev-note" role="note">
            {t.devEmailCode} <strong>{dev}</strong>
          </p>
        ) : null}
      </div>
    </div>
  );
}
