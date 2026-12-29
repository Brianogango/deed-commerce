import type { Metadata } from "next";
import Link from "next/link";

import { AddressForm } from "@/components/account/AddressForm";
import { DeleteAccountForm } from "@/components/account/DeleteAccountForm";
import { AccountHeader } from "@/components/AccountTabs";
import { ActionButton } from "@/components/ActionButton";
import { WelcomeForm } from "@/components/auth/WelcomeForm";
import { Icon } from "@/components/Icon";
import { MAX_ADDRESSES } from "@/lib/account-data";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { maskEmail } from "@/lib/email";
import { db } from "@/lib/db";
import { formatShortDate, fullName } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { nationalPhone } from "@/lib/phone";

import { makeDefaultAddress, removeAddress, signOutOtherDevices } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Profile",
    details: "Your details",
    saveDetails: "Save details",
    detailsSaved: "Saved.",
    signedIn: (p: string) => `Signed in with ${p}.`,
    securityLink: "Change your number, add a passkey or confirm your email ›",
    messages: "Message preferences ›",
    saved: "Saved items and price alerts ›",
    addresses: "Delivery addresses",
    addressesNote: (n: number) => `Checkout starts with your default address. Up to ${n}; delivery is in Nairobi for now.`,
    noAddresses: "No saved addresses yet. Add one and checkout fills it in for you.",
    isDefault: "Default",
    makeDefault: "Make default",
    remove: "Remove",
    addAddress: "Add an address",
    form: { label: "Name it (optional)", labelHint: "Home, office…", recipient: "Who the rider asks for", phone: "Their phone", town: "Town or estate", townHint: "e.g. Westlands", street: "Street or building", landmark: "Landmark (optional)", landmarkHint: "e.g. next to the chemist", save: "Save address", saving: "Saving…", saved: "Address saved." },
    done: { makeDefault: "Default address changed.", remove: "Address removed.", signOutOthers: "Signed out of your other devices." },
    security: "Signed in",
    thisDevice: "This device",
    lastSeen: (d: string) => `Last used ${d}`,
    signOutOthers: "Sign out of other devices",
    otherDevices: (n: number) => (n === 1 ? "1 other device" : `${n} other devices`),
    data: "Your data",
    dataNote: "Download everything the store keeps about you, or delete your account.",
    download: "Download my data",
    deleteTitle: "Delete account",
    deleteNote: "Your name, email, KRA PIN, addresses, saved items and sign-ins are removed, and you're signed out everywhere. Orders and receipts stay, without your name, because tax law requires them; warranties stay with the serial and receipt.",
    deleteForm: { confirm: "I understand. Delete my account.", button: "Delete my account", deleting: "Deleting…" },
    verifyFirst: "Addresses and your data appear once you've confirmed this number is yours.",
    verify: "Confirm it's you ›",
  },
  sw: {
    title: "Wasifu",
    details: "Taarifa zako",
    saveDetails: "Hifadhi taarifa",
    detailsSaved: "Imehifadhiwa.",
    signedIn: (p: string) => `Umeingia kwa ${p}.`,
    securityLink: "Badilisha namba yako, ongeza passkey au thibitisha barua pepe ›",
    messages: "Mapendeleo ya ujumbe ›",
    saved: "Vitu ulivyohifadhi na arifa za bei ›",
    addresses: "Anwani za kupelekewa",
    addressesNote: (n: number) => `Malipo yanaanza na anwani yako kuu. Hadi ${n}; tunapeleka Nairobi kwa sasa.`,
    noAddresses: "Bado hujahifadhi anwani. Ongeza moja na tutaijaza wakati wa kulipa.",
    isDefault: "Kuu",
    makeDefault: "Ifanye kuu",
    remove: "Ondoa",
    addAddress: "Ongeza anwani",
    form: { label: "Ipe jina (si lazima)", labelHint: "Nyumbani, ofisini…", recipient: "Mpelekaji amuulizie nani", phone: "Simu yake", town: "Mji au mtaa", townHint: "mf. Westlands", street: "Barabara au jengo", landmark: "Alama ya karibu (si lazima)", landmarkHint: "mf. karibu na duka la dawa", save: "Hifadhi anwani", saving: "Inahifadhi…", saved: "Anwani imehifadhiwa." },
    done: { makeDefault: "Anwani kuu imebadilishwa.", remove: "Anwani imeondolewa.", signOutOthers: "Umetoka kwenye vifaa vyako vingine." },
    security: "Umeingia",
    thisDevice: "Kifaa hiki",
    lastSeen: (d: string) => `Kilitumika ${d}`,
    signOutOthers: "Toka kwenye vifaa vingine",
    otherDevices: (n: number) => (n === 1 ? "Kifaa kingine 1" : `Vifaa vingine ${n}`),
    data: "Taarifa zako",
    dataNote: "Pakua kila kitu duka linachohifadhi kukuhusu, au futa akaunti yako.",
    download: "Pakua taarifa zangu",
    deleteTitle: "Futa akaunti",
    deleteNote: "Jina, barua pepe, KRA PIN, anwani, vitu ulivyohifadhi na kuingia kwako vinaondolewa, na unatolewa kila mahali. Oda na risiti zinabaki, bila jina lako, kwa sababu sheria ya kodi inazihitaji; dhamana zinabaki na namba ya siri na risiti.",
    deleteForm: { confirm: "Nimeelewa. Futa akaunti yangu.", button: "Futa akaunti yangu", deleting: "Inafuta…" },
    verifyFirst: "Anwani na taarifa zako zinaonekana ukishathibitisha kuwa namba hii ni yako.",
    verify: "Thibitisha ni wewe ›",
  },
});

/** A device name people recognise, from the browser's own description. */
function deviceName(ua: string | null): string {
  if (!ua) return "Browser";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac OS X/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return os ? `${browser} on ${os}` : browser;
}

export async function generateMetadata({ params }: PageProps<"/[lang]/account/profile">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Profile (A3.11): details, delivery addresses, where you're signed in, and your data rights. */
export default async function ProfilePage({ params, searchParams }: PageProps<"/[lang]/account/profile">) {
  const { lang, t: d } = await pageLang(params);
  const t = T[lang];
  const session = await requireSession("/account/profile");
  const c = session.customer;
  const [addresses, sessions] = await Promise.all([
    session.fullAccess ? db.address.findMany({ where: { customerId: c.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] }) : [],
    db.session.findMany({ where: { customerId: c.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } }),
  ]);
  const others = sessions.filter((s) => s.id !== session.id);
  const name = fullName(c);
  const detailsSaved = (await searchParams).saved === "1";
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/profile" />
      <div className="profile-grid">
        <section className="card profile-card" aria-labelledby="profile-details">
          <h2 className="t-h3" id="profile-details">
            {t.details}
          </h2>
          <p className="t-small t-muted">{t.signedIn(c.phone ? maskPhone(c.phone) : maskEmail(c.email ?? ""))}</p>
          <p className="t-small">
            <Link href="/account/security">{t.securityLink}</Link>
          </p>
          <p className="t-small">
            <Link href="/account/messages">{t.messages}</Link> · <Link href="/account/saved">{t.saved}</Link>
          </p>
          <WelcomeForm next="/account/profile?saved=1" savedNote={detailsSaved ? t.detailsSaved : undefined} name={session.fullAccess ? name : (c.firstName ?? "")} email={session.fullAccess ? (c.email ?? undefined) : undefined} t={{ name: d.auth.name, emailOptional: d.auth.emailOptional, forReceipts: d.auth.forReceipts, saving: d.auth.saving, continue: t.saveDetails }} />
        </section>

        <section className="card profile-card" aria-labelledby="profile-security">
          <h2 className="t-h3" id="profile-security">
            {t.security}
          </h2>
          <ul className="row-list">
            {sessions.map((s) => (
              <li key={s.id}>
                <span className="row-icon" aria-hidden="true">
                  <Icon name={/Android|iPhone|iPad/i.test(s.userAgent ?? "") ? "mobile-screen-button" : "laptop"} />
                </span>
                <span className="row-main">
                  <strong>{deviceName(s.userAgent)}</strong>
                  <span className="t-small t-muted">{s.id === session.id ? t.thisDevice : t.lastSeen(formatShortDate(s.lastSeenAt, lang))}</span>
                </span>
              </li>
            ))}
          </ul>
          {others.length ? (
            <ActionButton action={signOutOtherDevices} className="btn btn-outline btn-sm" done={t.done.signOutOthers}>
              {t.signOutOthers} · {t.otherDevices(others.length)}
            </ActionButton>
          ) : null}
        </section>

        {session.fullAccess ? (
          <>
            <section className="card profile-card profile-wide" aria-labelledby="profile-addresses">
              <h2 className="t-h3" id="profile-addresses">
                {t.addresses}
              </h2>
              <p className="t-small t-muted">{t.addressesNote(MAX_ADDRESSES)}</p>
              {addresses.length ? (
                <ul className="row-list">
                  {addresses.map((a) => (
                    <li key={a.id}>
                      <span className="row-main">
                        <strong>
                          {a.label ?? a.town}
                          {a.isDefault ? <span className="chip-tag">{t.isDefault}</span> : null}
                        </strong>
                        <span className="t-small t-muted">
                          {a.recipient} · {maskPhone(a.phone)}
                        </span>
                        <span className="t-small">{[a.street, a.town, a.landmark].filter(Boolean).join(", ")}</span>
                      </span>
                      <span className="row-actions">
                        {!a.isDefault ? (
                          <ActionButton action={makeDefaultAddress} fields={{ id: a.id }} done={t.done.makeDefault}>
                            {t.makeDefault}
                          </ActionButton>
                        ) : null}
                        <ActionButton action={removeAddress} fields={{ id: a.id }} className="link-btn link-danger" done={t.done.remove}>
                          {t.remove}
                        </ActionButton>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="t-body2">{t.noAddresses}</p>
              )}
              {addresses.length < MAX_ADDRESSES ? (
                <details className="disclosure" open={!addresses.length}>
                  <summary>{t.addAddress}</summary>
                  <AddressForm t={t.form} defaultName={name} defaultPhone={c.phone ? nationalPhone(c.phone) : ""} />
                </details>
              ) : null}
            </section>

            <section className="card profile-card profile-wide" aria-labelledby="profile-data">
              <h2 className="t-h3" id="profile-data">
                {t.data}
              </h2>
              <p className="t-small t-muted">{t.dataNote}</p>
              <p>
                <a href="/api/account/export" className="btn btn-outline btn-sm" download>
                  {t.download}
                </a>
              </p>
              <details className="disclosure disclosure-danger">
                <summary>{t.deleteTitle}</summary>
                <p className="t-small">{t.deleteNote}</p>
                <DeleteAccountForm t={t.deleteForm} />
              </details>
            </section>
          </>
        ) : (
          <section className="card profile-card profile-wide">
            <p className="t-body2">{t.verifyFirst}</p>
            <Link href="/account/verify?next=/account/profile" className="text-link">
              {t.verify}
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
