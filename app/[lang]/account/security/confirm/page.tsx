import type { Metadata } from "next";
import { SubmitButton } from "@/components/SubmitButton";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CodeForm } from "@/components/auth/CodeForm";
import { PasskeyButton } from "@/components/auth/PasskeyButton";
import { safeNext } from "@/lib/auth/request";
import { factorsOf } from "@/lib/auth/security";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { devLastEmailCode, maskEmail } from "@/lib/email";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { devLastCode } from "@/lib/sms";

import { checkReauth, passkeyReauth, passkeyReauthOptions, sendReauthEmail, sendReauthSms } from "../actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Confirm it's you",
    sub: "You're changing how you sign in, so we check it's really you first.",
    passkey: "Confirm with your passkey",
    emailCode: (e: string) => `Email a code to ${e}`,
    smsCode: (p: string) => `Text a code to ${p}`,
    sentEmail: (e: string) => `We emailed a code to ${e}.`,
    sentSms: (p: string) => `We texted a code to ${p}.`,
    limited: "Too many codes. Try again in a few minutes.",
    strong: "Because this account has a passkey or a confirmed email, a text message alone can't confirm changes. That keeps it safe if someone gets hold of your SIM.",
    stuck: "Can't use any of these? Visit a Deed shop with your ID.",
    back: "‹ Back",
    devCode: "Test site: your code is",
  },
  sw: {
    title: "Thibitisha ni wewe",
    sub: "Unabadilisha jinsi unavyoingia, kwa hiyo tunahakikisha kwanza ni wewe kweli.",
    passkey: "Thibitisha kwa passkey yako",
    emailCode: (e: string) => `Tuma namba ya siri kwa ${e}`,
    smsCode: (p: string) => `Tuma namba ya siri kwa SMS kwa ${p}`,
    sentEmail: (e: string) => `Tumetuma namba ya siri kwa ${e}.`,
    sentSms: (p: string) => `Tumetuma namba ya siri kwa ${p}.`,
    limited: "Namba nyingi mno. Jaribu tena baada ya dakika chache.",
    strong: "Kwa sababu akaunti hii ina passkey au barua pepe iliyothibitishwa, SMS peke yake haiwezi kuthibitisha mabadiliko. Hii inailinda mtu akipata SIM yako.",
    stuck: "Huwezi kutumia yoyote kati ya hizi? Tembelea duka la Deed ukiwa na kitambulisho.",
    back: "‹ Rudi",
    devCode: "Tovuti ya majaribio: namba yako ni",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/security/confirm">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function ConfirmPage({ params, searchParams }: PageProps<"/[lang]/account/security/confirm">) {
  const { lang, t: d } = await pageLang(params);
  const t = T[lang];
  const sp = await searchParams;
  const next = safeNext(sp.next, "/account/security");
  const session = await requireSession(`/account/security/confirm?next=${encodeURIComponent(next)}`);
  if (!session.fullAccess) redirect(`/account/verify?next=${encodeURIComponent(next)}`);
  const c = session.customer;
  const f = await factorsOf(c);
  const sent = sp.sent === "email" && f.email ? "email" : sp.sent === "sms" && f.smsAllowed ? "sms" : null;
  const codeT = { sixDigit: d.auth.sixDigit, digit: d.auth.digit, checking: d.auth.checking, continue: d.auth.continue };
  const dev = sent === "email" && f.email ? devLastEmailCode(f.email) : sent === "sms" && c.phone ? devLastCode(c.phone) : undefined;

  return (
    <div className="container">
      <div className="auth-card">
        <Link href="/account/security" className="back-link" style={{ marginTop: 0 }}>
          {t.back}
        </Link>
        <h1 className="t-h2">{t.title}</h1>
        <p className="t-small t-muted">{t.sub}</p>
        {sp.limited ? <p className="notice notice-warning">{t.limited}</p> : null}

        {sent ? (
          <>
            <p className="t-small">{sent === "email" ? t.sentEmail(maskEmail(f.email!)) : t.sentSms(maskPhone(c.phone ?? ""))}</p>
            <CodeForm next={next} action={checkReauth} fields={{ via: sent }} t={codeT} />
            {dev ? (
              <p className="dev-note" role="note">
                {t.devCode} <strong>{dev}</strong>
              </p>
            ) : null}
          </>
        ) : null}

        {f.passkeys ? (
          <PasskeyButton
            getOptions={passkeyReauthOptions}
            finish={passkeyReauth}
            next={next}
            className={sent ? "btn btn-outline btn-block" : "btn btn-secondary btn-lg btn-block"}
            t={{ label: t.passkey, waiting: d.auth.passkeyWaiting, failed: d.auth.passkeyFailed, unsupported: d.auth.passkeyUnsupported }}
          />
        ) : null}
        {f.email ? (
          <form action={sendReauthEmail}>
            <input type="hidden" name="next" value={next} />
            <SubmitButton className="btn btn-outline btn-block">
              {t.emailCode(maskEmail(f.email))}
            </SubmitButton>
          </form>
        ) : null}
        {f.smsAllowed ? (
          <form action={sendReauthSms}>
            <input type="hidden" name="next" value={next} />
            <SubmitButton className={sent ? "btn btn-outline btn-block" : "btn btn-secondary btn-lg btn-block"}>
              {t.smsCode(maskPhone(c.phone ?? ""))}
            </SubmitButton>
          </form>
        ) : (
          <p className="t-small t-muted">{t.strong}</p>
        )}
        <p className="t-small t-muted">{t.stuck}</p>
      </div>
    </div>
  );
}
