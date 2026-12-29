import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CodeForm } from "@/components/auth/CodeForm";
import { EmailForm } from "@/components/auth/EmailForm";
import { recentlyVerified } from "@/lib/auth/security";
import { requireSession } from "@/lib/auth/session";
import { devLastEmailCode, maskEmail } from "@/lib/email";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

import { confirmEmail, startEmail } from "../actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Confirm your email",
    how: "We'll email you a code. Once confirmed, you can sign in with this email if you lose your number, and we'll send security alerts there.",
    sentTo: (e: string) => `Enter the code we emailed to ${e}.`,
    other: "‹ Use a different email",
    back: "‹ Sign-in and security",
    devCode: "Test site, no email provider yet: your code is",
  },
  sw: {
    title: "Thibitisha barua pepe yako",
    how: "Tutakutumia namba ya siri kwa barua pepe. Ikithibitishwa, unaweza kuingia kwa barua pepe hii ukipoteza namba yako, na tutatuma arifa za usalama huko.",
    sentTo: (e: string) => `Weka namba ya siri tuliyotuma kwa ${e}.`,
    other: "‹ Tumia barua pepe nyingine",
    back: "‹ Kuingia na usalama",
    devCode: "Tovuti ya majaribio, bado hakuna mtoa huduma wa barua pepe: namba yako ni",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/security/email">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function ConfirmEmailPage({ params, searchParams }: PageProps<"/[lang]/account/security/email">) {
  const { lang, t: d } = await pageLang(params);
  const t = T[lang];
  const session = await requireSession("/account/security/email");
  if (!session.fullAccess) redirect("/account/verify?next=/account/security/email");
  if (!recentlyVerified(session)) redirect("/account/security/confirm?next=/account/security/email");
  const pending = (await cookies()).get("deed_new_email")?.value;
  const step = (await searchParams).step === "code" && pending ? "code" : "email";
  const dev = step === "code" && pending ? devLastEmailCode(pending) : undefined;
  const c = session.customer;

  return (
    <div className="container">
      <div className="auth-card">
        <Link href={step === "code" ? "/account/security/email" : "/account/security"} className="back-link" style={{ marginTop: 0 }}>
          {step === "code" ? t.other : t.back}
        </Link>
        <h1 className="t-h2">{t.title}</h1>
        {step === "email" ? (
          <>
            <p className="t-small">{t.how}</p>
            <EmailForm next="/account/security" action={startEmail} defaultEmail={c.emailVerifiedAt ? undefined : (c.email ?? undefined)} t={{ email: d.auth.email, sending: d.auth.sending, sendCode: d.auth.sendCode }} />
          </>
        ) : (
          <>
            <p className="t-small">{t.sentTo(maskEmail(pending!))}</p>
            <CodeForm next="/account/security" action={confirmEmail} t={{ sixDigit: d.auth.sixDigit, digit: d.auth.digit, checking: d.auth.checking, continue: d.auth.continue }} />
            {dev ? (
              <p className="dev-note" role="note">
                {t.devCode} <strong>{dev}</strong>
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
