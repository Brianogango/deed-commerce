import type { Metadata } from "next";
import { SubmitButton } from "@/components/SubmitButton";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CodeForm } from "@/components/auth/CodeForm";
import { isCheckout, safeNext } from "@/lib/auth/request";
import { maskPhone } from "@/lib/auth/tokens";
import { devLastCode } from "@/lib/sms";

import { resendCode } from "../actions";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in/code">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.auth.codeTitle, ...pageMeta(lang, "/sign-in/code"), robots: { index: false } };
}

export default async function CodePage({ params, searchParams }: PageProps<"/[lang]/sign-in/code">) {
  const { t: d } = await pageLang(params);
  const t = d.auth;
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const phone = (await cookies()).get("deed_signin_phone")?.value;
  if (!phone) redirect(`/sign-in/phone?next=${encodeURIComponent(next)}`);
  const dev = devLastCode(phone);
  return (
    <div className="container">
      <div className={`auth-card${isCheckout(next) ? " auth-checkout" : ""}`}>
        <Link href={`/sign-in/phone?next=${encodeURIComponent(next)}`} className="back-link" style={{ marginTop: 0 }}>
          {t.changeNumber}
        </Link>
        {isCheckout(next) ? <p className="eyebrow">{t.checkoutStep}</p> : null}
        <h1 className="t-h2">{t.codeTitle}</h1>
        <p className="t-small t-muted">{t.sentTo(maskPhone(phone))}</p>
        {sp.resent ? <p className="notice notice-success">{t.resent}</p> : null}
        {sp.limited ? <p className="notice notice-warning">{t.limited}</p> : null}
        <CodeForm next={next} t={{ sixDigit: t.sixDigit, digit: t.digit, checking: t.checking, continue: t.continue }} />
        <form action={resendCode}>
          <input type="hidden" name="next" value={next} />
          <SubmitButton className="text-link" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}>
            {t.resend}
          </SubmitButton>
        </form>
        {dev ? (
          <p className="dev-note" role="note">
            {t.devCode} <strong>{dev}</strong>
          </p>
        ) : null}
      </div>
    </div>
  );
}
