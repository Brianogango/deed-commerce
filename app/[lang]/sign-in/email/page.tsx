import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { redirect } from "next/navigation";

import { EmailForm } from "@/components/auth/EmailForm";
import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

import { sendEmailCode } from "../actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in/email">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.auth.emailTitle, ...pageMeta(lang, "/sign-in/email"), robots: { index: false } };
}

/** Lost or changed number: sign in with a confirmed email and a code. */
export default async function EmailSignInPage({ params, searchParams }: PageProps<"/[lang]/sign-in/email">) {
  const { t: d } = await pageLang(params);
  const t = d.auth;
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next);
  return (
    <div className="container">
      <div className="auth-card">
        <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="back-link" style={{ marginTop: 0 }}>
          {t.usePhone}
        </Link>
        <h1 className="t-h2">{t.emailTitle}</h1>
        <p className="t-small t-muted">{t.emailSub}</p>
        <EmailForm next={next} action={sendEmailCode} t={{ email: t.email, sending: t.sending, sendCode: t.sendCode }} />
      </div>
    </div>
  );
}
