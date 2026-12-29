import type { Metadata } from "next";
import { SubmitButton } from "@/components/SubmitButton";
import Link from "next/link";

import { linkFor } from "@/lib/auth/security";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { site } from "@/lib/site";

import { lockAccountFromLink } from "../../account/security/actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Lock your Deed account",
    what: {
      phone_changed: "The phone number on your Deed account was changed.",
      new_device: "Someone signed in to your Deed account on a new device.",
      email_changed: "The email on your Deed account was changed.",
      passkey_added: "A passkey was added to your Deed account.",
    } as Record<string, string>,
    ask: "If this wasn't you, lock your account now. Everyone is signed out straight away, anything added in the last 7 days is taken off, and a text code alone won't open it again.",
    then: "To get back in, sign in with a passkey or confirmed email you had before, or visit a Deed shop with your ID.",
    lock: "Lock my account",
    wasMe: "It was me ›",
    locked: "Your account is locked. Everyone has been signed out.",
    lockedThen: (p: string) => `Sign in with your passkey or confirmed email to unlock it, or visit a Deed shop with your ID. Questions? Call ${p}.`,
    expired: "This link has expired or was already used. If you're worried about your account, call Deed.",
  },
  sw: {
    title: "Funga akaunti yako ya Deed",
    what: {
      phone_changed: "Namba ya simu kwenye akaunti yako ya Deed ilibadilishwa.",
      new_device: "Mtu aliingia kwenye akaunti yako ya Deed kwa kifaa kipya.",
      email_changed: "Barua pepe kwenye akaunti yako ya Deed ilibadilishwa.",
      passkey_added: "Passkey iliongezwa kwenye akaunti yako ya Deed.",
    } as Record<string, string>,
    ask: "Kama si wewe, funga akaunti yako sasa. Kila mtu anatolewa mara moja, chochote kilichoongezwa siku 7 zilizopita kinaondolewa, na SMS peke yake haitaifungua tena.",
    then: "Ili kurudi, ingia kwa passkey au barua pepe iliyothibitishwa uliyokuwa nayo awali, au tembelea duka la Deed ukiwa na kitambulisho.",
    lock: "Funga akaunti yangu",
    wasMe: "Ilikuwa mimi ›",
    locked: "Akaunti yako imefungwa. Kila mtu ametolewa.",
    lockedThen: (p: string) => `Ingia kwa passkey au barua pepe iliyothibitishwa kuifungua, au tembelea duka la Deed ukiwa na kitambulisho. Maswali? Piga ${p}.`,
    expired: "Kiungo hiki kimeisha muda au kimeshatumika. Kama una wasiwasi kuhusu akaunti yako, piga Deed.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/lock/[token]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** "Not you?" from a security alert. A button, not the link itself, locks: link previews mustn't lock accounts. */
export default async function LockPage({ params, searchParams }: PageProps<"/[lang]/lock/[token]">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { token } = await params;
  const locked = Boolean((await searchParams).locked);
  const link = locked ? null : await linkFor(token);
  return (
    <div className="container">
      <div className="auth-card">
        <h1 className="t-h2">{t.title}</h1>
        {locked ? (
          <>
            <p className="notice notice-success">{t.locked}</p>
            <p className="t-small">{t.lockedThen(site.phoneDisplay)}</p>
          </>
        ) : link ? (
          <>
            <p className="t-body2">
              <strong>{t.what[link.kind] ?? t.what.new_device}</strong>
            </p>
            <p className="t-small">{t.ask}</p>
            <form action={lockAccountFromLink}>
              <input type="hidden" name="token" value={token} />
              <SubmitButton className="btn btn-danger btn-lg btn-block">
                {t.lock}
              </SubmitButton>
            </form>
            <p className="t-small t-muted">{t.then}</p>
            <Link href="/" className="text-link">
              {t.wasMe}
            </Link>
          </>
        ) : (
          <p className="t-body2">{t.expired}</p>
        )}
      </div>
    </div>
  );
}
