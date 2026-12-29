import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CodeForm } from "@/components/auth/CodeForm";
import { PhoneForm } from "@/components/auth/PhoneForm";
import { recentlyVerified } from "@/lib/auth/security";
import { safeNext } from "@/lib/auth/request";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { devLastCode } from "@/lib/sms";

import { confirmNewPhone, sendNewPhone } from "../actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Change your phone number",
    current: (p: string) => `Your account uses ${p} now.`,
    how: "We'll text a code to your new number. Once you enter it, your account moves to the new number. Your orders, warranties and repairs stay with you.",
    newPhone: "New phone number",
    after: "We'll also text your old number, so you'll know if someone else ever tries this. Other phones and computers are signed out.",
    sentTo: (p: string) => `Enter the code we texted to ${p}.`,
    other: "‹ Use a different number",
    back: "‹ Sign-in and security",
    devCode: "Test site: your code is",
    addTitle: "Add your phone number",
    addHow: "We use it for M-Pesa payments and SMS updates on your orders and repairs. We'll text a code to check it's yours.",
    phone: "Phone number",
    backPlain: "‹ Back",
    usePhoneAccount: "Sign in with that number instead",
  },
  sw: {
    title: "Badilisha namba yako ya simu",
    current: (p: string) => `Akaunti yako inatumia ${p} sasa.`,
    how: "Tutatuma namba ya siri kwa namba yako mpya. Ukiiweka, akaunti yako inahamia kwenye namba mpya. Oda, dhamana na matengenezo yako yanabaki nawe.",
    newPhone: "Namba mpya ya simu",
    after: "Pia tutatuma SMS kwa namba yako ya zamani, ili ujue kama mtu mwingine atajaribu hivi. Simu na kompyuta nyingine zinatolewa.",
    sentTo: (p: string) => `Weka namba ya siri tuliyotuma kwa ${p}.`,
    other: "‹ Tumia namba nyingine",
    back: "‹ Kuingia na usalama",
    devCode: "Tovuti ya majaribio: namba yako ni",
    addTitle: "Ongeza namba yako ya simu",
    addHow: "Tunaitumia kwa malipo ya M-Pesa na taarifa za SMS kuhusu oda na matengenezo yako. Tutatuma namba ya siri kuhakikisha ni yako.",
    phone: "Namba ya simu",
    backPlain: "‹ Rudi",
    usePhoneAccount: "Ingia kwa namba hiyo badala yake",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/security/phone">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function ChangePhonePage({ params, searchParams }: PageProps<"/[lang]/account/security/phone">) {
  const { lang, t: d } = await pageLang(params);
  const t = T[lang];
  const sp = await searchParams;
  // Sent here to add a first number (an email or Google account): come back to where they were.
  const next = safeNext(sp.next, "/account/security");
  const here = `/account/security/phone${next === "/account/security" ? "" : `?next=${encodeURIComponent(next)}`}`;
  const session = await requireSession(here);
  if (!session.fullAccess) redirect(`/account/verify?next=${encodeURIComponent(here)}`);
  if (!recentlyVerified(session)) redirect(`/account/security/confirm?next=${encodeURIComponent(here)}`);
  const adding = !session.customer.phone;
  const pending = (await cookies()).get("deed_new_phone")?.value;
  const step = sp.step === "code" && pending ? "code" : "phone";
  const dev = step === "code" && pending ? devLastCode(pending) : undefined;

  return (
    <div className="container">
      <div className="auth-card">
        <Link href={step === "code" ? here : next} className="back-link" style={{ marginTop: 0 }}>
          {step === "code" ? t.other : adding ? t.backPlain : t.back}
        </Link>
        <h1 className="t-h2">{adding ? t.addTitle : t.title}</h1>
        {step === "phone" ? (
          <>
            {session.customer.phone ? <p className="t-small t-muted">{t.current(maskPhone(session.customer.phone))}</p> : null}
            <p className="t-small">{adding ? t.addHow : t.how}</p>
            <PhoneForm next={next} action={sendNewPhone} t={{ phone: adding ? t.phone : t.newPhone, sending: d.auth.sending, sendCode: d.auth.sendCode }} />
            {adding ? null : <p className="t-small t-muted">{t.after}</p>}
          </>
        ) : (
          <>
            <p className="t-small">{t.sentTo(maskPhone(pending!))}</p>
            <CodeForm next={next} action={confirmNewPhone} t={{ sixDigit: d.auth.sixDigit, digit: d.auth.digit, checking: d.auth.checking, continue: d.auth.continue, usePhoneAccount: t.usePhoneAccount }} />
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
