import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { WelcomeForm } from "@/components/auth/WelcomeForm";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    title: "Profile",
    details: "Your details",
    signedIn: (p: string) => `Signed in with ${p}. To change your number, visit a Deed shop with your ID; warranties stay with the serial and receipt.`,
    messages: "Message preferences ›",
    saved: "Saved items and price alerts ›",
  },
  sw: {
    title: "Wasifu",
    details: "Taarifa zako",
    signedIn: (p: string) => `Umeingia kwa ${p}. Kubadilisha namba yako, tembelea duka la Deed ukiwa na kitambulisho; dhamana zinabaki na namba ya siri ya kifaa na risiti.`,
    messages: "Mapendeleo ya ujumbe ›",
    saved: "Vitu ulivyohifadhi na arifa za bei ›",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/profile">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function ProfilePage({ params }: PageProps<"/[lang]/account/profile">) {
  const { lang, t: d } = await pageLang(params);
  const t = T[lang];
  const session = await requireSession("/account/profile");
  const c = session.customer;
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/profile" />
      <div className="card" style={{ maxWidth: 520, padding: 24 }}>
        <h2 className="t-h3">{t.details}</h2>
        <p className="t-small t-muted" style={{ margin: "4px 0 16px" }}>
          {t.signedIn(maskPhone(c.phone))}
        </p>
        <p className="t-small" style={{ marginBottom: 12 }}>
          <Link href="/account/messages">{t.messages}</Link> · <Link href="/account/saved">{t.saved}</Link>
        </p>
        <WelcomeForm next="/account/profile" name={session.fullAccess ? [c.firstName, c.lastName].filter(Boolean).join(" ") : c.firstName ?? ""} email={session.fullAccess ? (c.email ?? undefined) : undefined} t={{ name: d.auth.name, emailOptional: d.auth.emailOptional, forReceipts: d.auth.forReceipts, saving: d.auth.saving, continue: d.auth.continue }} />
      </div>
    </div>
  );
}
