import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PhoneForm } from "@/components/auth/PhoneForm";
import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.auth.signInTitle, ...pageMeta(lang, "/sign-in"), robots: { index: false } };
}

/** Sign in or sign up with a phone number and a one-time code (A2.1, §9). */
export default async function SignInPage({ params, searchParams }: PageProps<"/[lang]/sign-in">) {
  const { t: d } = await pageLang(params);
  const t = d.auth;
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next);
  return (
    <div className="container">
      <div className="auth-card">
        <h1 className="t-h2">{t.heading}</h1>
        <p className="t-small t-muted">{t.sub}</p>
        <PhoneForm next={next} t={{ phone: t.phone, sending: t.sending, sendCode: t.sendCode }} />
        <p className="t-small t-muted">
          {t.terms} <Link href="/privacy">{t.privacy}</Link>.
        </p>
        <Link href="/business" className="card auth-alt">
          <strong>{t.businessQ}</strong>
          <span className="t-small t-muted">{t.businessText}</span>
        </Link>
      </div>
    </div>
  );
}
