import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PasskeyButton } from "@/components/auth/PasskeyButton";
import { PhoneForm } from "@/components/auth/PhoneForm";
import { isCheckout, safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

import { passkeyOptions, passkeySignIn } from "./actions";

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
  // On the way to checkout: say so, and leave out the business account card.
  const checkout = isCheckout(next);
  return (
    <div className="container">
      <div className={`auth-card${checkout ? " auth-checkout" : ""}`}>
        {checkout ? <p className="eyebrow">{t.checkoutStep}</p> : null}
        <h1 className="t-h2">{checkout ? t.checkoutHeading : t.heading}</h1>
        <p className="t-small t-muted">{checkout ? t.checkoutSub : t.sub}</p>
        <PhoneForm next={next} t={{ phone: t.phone, sending: t.sending, sendCode: t.sendCode }} />
        <p className="auth-or t-small t-muted">{t.or}</p>
        <PasskeyButton getOptions={passkeyOptions} finish={passkeySignIn} next={next} t={{ label: t.passkey, waiting: t.passkeyWaiting, failed: t.passkeyFailed, unsupported: t.passkeyUnsupported }} />
        <p className="t-small t-muted" style={{ marginTop: 4 }}>
          {t.passkeyHint}{" "}
          <Link href={`/sign-in/email?next=${encodeURIComponent(next)}`}>{t.useEmail}</Link>
        </p>
        <p className="t-small t-muted">
          {t.terms} <Link href="/privacy">{t.privacy}</Link>.
        </p>
        {checkout ? null : (
          <div className="card auth-alt">
            <strong>{t.businessQ}</strong>
            <span className="t-small t-muted">{t.businessText}</span>
            <span className="action-row">
              <a href="/b/register" className="text-link">
                {t.businessRegister} ›
              </a>
              <a href="/b/sign-in" className="text-link">
                {t.businessSignIn} ›
              </a>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
