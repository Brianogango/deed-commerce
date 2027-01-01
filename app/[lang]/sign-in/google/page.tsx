import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { notFound, redirect } from "next/navigation";

import { EmailForm } from "@/components/auth/EmailForm";
import { googleStandIn } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { pageLang } from "@/lib/i18n/request";

import { googleStandInSignIn } from "../actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in/google">): Promise<Metadata> {
  const { t } = await pageLang(params);
  return { title: t.auth.googleTestTitle, robots: { index: false } };
}

/** Test sites without Google keys only: plays Google's account picker. 404 everywhere else. */
export default async function GoogleStandInPage({ params, searchParams }: PageProps<"/[lang]/sign-in/google">) {
  if (!googleStandIn()) notFound();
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
        <h1 className="t-h2">{t.googleTestTitle}</h1>
        <p className="dev-note" role="note">
          {t.googleTestSub}
        </p>
        <EmailForm next={next} action={googleStandInSignIn} primary t={{ email: t.email, sending: t.sending, sendCode: t.googleTestGo }} />
      </div>
    </div>
  );
}
