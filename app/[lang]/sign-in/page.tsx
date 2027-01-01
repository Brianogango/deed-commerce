import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { redirect } from "next/navigation";

import { EmailForm } from "@/components/auth/EmailForm";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { PasskeyButton } from "@/components/auth/PasskeyButton";
import { googleAvailable } from "@/lib/auth/google";
import { isCheckout, safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { getBizSession } from "@/lib/business/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

import { passkeyOptions, passkeySignIn, sendEmailCode } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.auth.signInTitle, ...pageMeta(lang, "/sign-in"), robots: { index: false } };
}

/**
 * Sign in or sign up with Google or an emailed code; no phone number needed (a phone is asked
 * only where it's used: M-Pesa, SMS updates, repairs). Accounts made with a phone number still
 * sign in by SMS, one link down.
 */
export default async function SignInPage({ params, searchParams }: PageProps<"/[lang]/sign-in">) {
  const { t: d } = await pageLang(params);
  const t = d.auth;
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getSession()) redirect(next);
  // On the way to checkout: say so, and leave out the business account card.
  const checkout = isCheckout(next);
  const google = googleAvailable();
  // Signed in to Deed Business in this browser: say that this is the separate, personal account.
  const biz = await getBizSession().catch(() => null);
  return (
    <div className="container">
      <div className={`auth-card${checkout ? " auth-checkout" : ""}`}>
        {checkout ? <p className="eyebrow">{t.checkoutStep}</p> : null}
        <h1 className="t-h2">{checkout ? t.checkoutHeading : t.heading}</h1>
        <p className="t-small t-muted">{checkout ? (google ? t.checkoutSub : t.checkoutSubNoGoogle) : google ? t.sub : t.subNoGoogle}</p>
        {biz ? (
          <p className="notice t-small" role="note">
            {t.bizSignedIn.replaceAll("{org}", biz.user.organisation.name)}
          </p>
        ) : null}
        {sp.google === "failed" ? (
          <p className="notice notice-warning" role="alert">
            {t.googleFailed}
          </p>
        ) : null}
        {google ? (
          <>
            <GoogleButton href={`/api/auth/google?next=${encodeURIComponent(next)}`} label={t.google} />
            <p className="auth-or t-small t-muted">{t.or}</p>
          </>
        ) : null}
        <EmailForm next={next} action={sendEmailCode} primary={!google} autoFocus={false} t={{ email: t.email, sending: t.sending, sendCode: t.emailMe }} />
        <p className="auth-or t-small t-muted">{t.or}</p>
        <PasskeyButton getOptions={passkeyOptions} finish={passkeySignIn} next={next} t={{ label: t.passkey, waiting: t.passkeyWaiting, failed: t.passkeyFailed, unsupported: t.passkeyUnsupported }} />
        <p className="t-small t-muted" style={{ marginTop: 4 }}>
          {t.passkeyHint}
        </p>
        <p className="t-small">
          <Link href={`/sign-in/phone?next=${encodeURIComponent(next)}`}>{t.phoneLink}</Link>
        </p>
        <p className="t-small t-muted">
          {t.terms} <Link href="/terms">{t.termsLink}</Link> {t.and} <Link href="/privacy">{t.privacy}</Link>.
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
