import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { ActionButton } from "@/components/ActionButton";
import { AddPasskeyButton } from "@/components/auth/AddPasskeyButton";
import { Icon } from "@/components/Icon";
import { factorsOf } from "@/lib/auth/security";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { maskEmail } from "@/lib/email";
import { formatShortDate } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

import { addPasskey, addPasskeyOptions, removePasskey } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Sign-in and security",
    intro: "Your account stays yours even if your number changes. Add a passkey or confirm your email so you can always get back in.",
    phone: "Phone number",
    phoneNote: "Sign in with a code by SMS. If you get a new number, change it here first.",
    change: "Change ›",
    noPhone: "No phone number yet",
    addPhone: "Add a phone number ›",
    email: "Email",
    emailNone: "No confirmed email yet. Confirm one to sign in if you lose your phone, and to get security alerts.",
    emailUnconfirmed: (e: string) => `${e} is on your account but not confirmed, so it can't sign in yet.`,
    emailConfirmed: (e: string) => `${e}, confirmed. You can sign in with it.`,
    confirm: "Confirm an email ›",
    passkeys: "Passkeys",
    passkeysNote: "Sign in with your fingerprint, face or screen lock. Nothing to type, and it can't be phished. Keeps working if your SIM changes.",
    noPasskeys: "No passkeys yet.",
    added: (d: string) => `Added ${d}`,
    used: (d: string) => `last used ${d}`,
    remove: "Remove",
    add: "Add a passkey",
    adding: "Waiting for your device…",
    addFailed: "Your device didn't make a passkey. Try again.",
    unsupported: "This browser can't make passkeys. Try Chrome or Safari on your phone.",
    addedOk: "Passkey added. Use it next time you sign in.",
    devices: "Where you're signed in ›",
    donePhone: "Your number is changed. We texted your old number and other devices were signed out.",
    doneAdded: "Your phone number is added. You can sign in with it too.",
    doneJoined: "That number already had a Deed account, so you're now signed in to it. Your email (or Google) signs in to this account from now on.",
    doneEmail: "Your email is confirmed.",
    lostTitle: "Lost your phone?",
    lostNote: "Sign in with your passkey or confirmed email and change your number here. No passkey or email? Visit a Deed shop with your ID and staff will move your account to your new number.",
  },
  sw: {
    title: "Kuingia na usalama",
    intro: "Akaunti yako inabaki yako hata namba yako ikibadilika. Ongeza passkey au thibitisha barua pepe yako ili uweze kuingia kila wakati.",
    phone: "Namba ya simu",
    phoneNote: "Ingia kwa namba ya siri kwa SMS. Ukipata namba mpya, ibadilishe hapa kwanza.",
    change: "Badilisha ›",
    noPhone: "Bado hakuna namba ya simu",
    addPhone: "Ongeza namba ya simu ›",
    email: "Barua pepe",
    emailNone: "Bado hakuna barua pepe iliyothibitishwa. Ithibitishe ili uingie ukipoteza simu, na upate arifa za usalama.",
    emailUnconfirmed: (e: string) => `${e} iko kwenye akaunti yako lakini haijathibitishwa, kwa hiyo bado haiwezi kukuingiza.`,
    emailConfirmed: (e: string) => `${e}, imethibitishwa. Unaweza kuingia nayo.`,
    confirm: "Thibitisha barua pepe ›",
    passkeys: "Passkey",
    passkeysNote: "Ingia kwa alama ya kidole, uso au kufuli ya skrini. Hakuna cha kuandika, na haiwezi kuibiwa kwa ulaghai. Inaendelea kufanya kazi hata SIM ikibadilika.",
    noPasskeys: "Bado hakuna passkey.",
    added: (d: string) => `Iliongezwa ${d}`,
    used: (d: string) => `ilitumika ${d}`,
    remove: "Ondoa",
    add: "Ongeza passkey",
    adding: "Inasubiri kifaa chako…",
    addFailed: "Kifaa chako hakikutengeneza passkey. Jaribu tena.",
    unsupported: "Kivinjari hiki hakiwezi kutengeneza passkey. Jaribu Chrome au Safari kwenye simu yako.",
    addedOk: "Passkey imeongezwa. Itumie utakapoingia tena.",
    devices: "Ulipoingia ›",
    donePhone: "Namba yako imebadilishwa. Tumetuma SMS kwa namba yako ya zamani na vifaa vingine vimetolewa.",
    doneAdded: "Namba yako ya simu imeongezwa. Unaweza pia kuingia nayo.",
    doneJoined: "Namba hiyo tayari ilikuwa na akaunti ya Deed, kwa hivyo sasa umeingia ndani yake. Barua pepe yako (au Google) inaingia kwenye akaunti hii kuanzia sasa.",
    doneEmail: "Barua pepe yako imethibitishwa.",
    lostTitle: "Umepoteza simu?",
    lostNote: "Ingia kwa passkey au barua pepe iliyothibitishwa kisha ubadilishe namba hapa. Huna passkey wala barua pepe? Tembelea duka la Deed ukiwa na kitambulisho na wafanyakazi watahamisha akaunti yako kwenye namba mpya.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/security">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function SecurityPage({ params, searchParams }: PageProps<"/[lang]/account/security">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await requireSession("/account/security");
  if (!session.fullAccess) redirect("/account/verify?next=/account/security");
  const c = session.customer;
  const sp = await searchParams;
  const [f, passkeys] = await Promise.all([factorsOf(c), db.passkey.findMany({ where: { customerId: c.id }, orderBy: { createdAt: "asc" } })]);

  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/profile" />
      <h2 className="t-h2" style={{ marginBottom: 8 }}>
        {t.title}
      </h2>
      <p className="t-body2 t-muted" style={{ marginBottom: 16, maxWidth: 640 }}>
        {t.intro}
      </p>
      {sp.done === "phone" ? <p className="notice notice-success">{t.donePhone}</p> : null}
      {sp.done === "added" ? <p className="notice notice-success">{t.doneAdded}</p> : null}
      {sp.done === "joined" ? <p className="notice notice-success">{t.doneJoined}</p> : null}
      {sp.done === "email" ? <p className="notice notice-success">{t.doneEmail}</p> : null}
      <div className="profile-grid">
        <section className="card profile-card" aria-labelledby="sec-phone">
          <h3 className="t-h3" id="sec-phone">
            {t.phone}
          </h3>
          <p className="t-body2">
            <strong>{c.phone ? maskPhone(c.phone) : t.noPhone}</strong>
          </p>
          <p className="t-small t-muted">{t.phoneNote}</p>
          <Link href="/account/security/phone" className="text-link">
            {c.phone ? t.change : t.addPhone}
          </Link>
        </section>

        <section className="card profile-card" aria-labelledby="sec-email">
          <h3 className="t-h3" id="sec-email">
            {t.email}
          </h3>
          <p className="t-small">{f.email ? t.emailConfirmed(maskEmail(f.email)) : c.email ? t.emailUnconfirmed(maskEmail(c.email)) : t.emailNone}</p>
          <Link href="/account/security/email" className="text-link">
            {f.email ? t.change : t.confirm}
          </Link>
        </section>

        <section className="card profile-card profile-wide" aria-labelledby="sec-passkeys">
          <h3 className="t-h3" id="sec-passkeys">
            {t.passkeys}
          </h3>
          <p className="t-small t-muted">{t.passkeysNote}</p>
          {passkeys.length ? (
            <ul className="row-list">
              {passkeys.map((p) => (
                <li key={p.id}>
                  <span className="row-icon" aria-hidden="true">
                    <Icon name={/phone|iPhone|iPad/i.test(p.label) ? "mobile-screen-button" : "laptop"} />
                  </span>
                  <span className="row-main">
                    <strong>{p.label}</strong>
                    <span className="t-small t-muted">
                      {t.added(formatShortDate(p.createdAt, lang))}
                      {p.lastUsedAt ? ` · ${t.used(formatShortDate(p.lastUsedAt, lang))}` : ""}
                    </span>
                  </span>
                  <span className="row-actions">
                    <ActionButton action={removePasskey} fields={{ id: p.id }} className="link-btn link-danger">
                      {t.remove}
                    </ActionButton>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-body2">{t.noPasskeys}</p>
          )}
          <AddPasskeyButton
            getOptions={addPasskeyOptions}
            save={addPasskey}
            confirmHref="/account/security/confirm?next=/account/security"
            t={{ label: t.add, waiting: t.adding, failed: t.addFailed, unsupported: t.unsupported, added: t.addedOk }}
          />
        </section>

        <section className="card profile-card profile-wide" aria-labelledby="sec-lost">
          <h3 className="t-h3" id="sec-lost">
            {t.lostTitle}
          </h3>
          <p className="t-small t-muted">{t.lostNote}</p>
          <Link href="/account/profile" className="text-link">
            {t.devices}
          </Link>
        </section>
      </div>
    </div>
  );
}
