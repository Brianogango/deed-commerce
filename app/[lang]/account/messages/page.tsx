import type { Metadata } from "next";

import { AccountHeader } from "@/components/AccountTabs";
import { MessagePrefsForm } from "@/components/MessagePrefsForm";
import { requireSession } from "@/lib/auth/session";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { CHANNELS, resolvePrefs, TOPIC_LABEL_SW, TOPICS } from "@/lib/messages";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({ en: { title: "Messages" }, sw: { title: "Ujumbe" } });

export async function generateMetadata({ params }: PageProps<"/[lang]/account/messages">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Message preferences by channel (A3.11). */
export default async function MessagesPage({ params }: PageProps<"/[lang]/account/messages">) {
  const { lang } = await pageLang(params);
  const session = await requireSession("/account/messages");
  const c = session.customer;
  const prefs = resolvePrefs(c.messagePrefs, c.marketingConsent);
  const rows = TOPICS.map((t) => ({ id: t.id, label: lang === "sw" ? TOPIC_LABEL_SW[t.id] : t.label, locked: "locked" in t && Boolean(t.locked), consent: "consent" in t && Boolean(t.consent), allowed: [...("only" in t ? t.only : CHANNELS)], on: prefs[t.id] }));
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/profile" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h3" style={{ marginBottom: 12 }}>
          {T[lang].title}
        </h2>
        <MessagePrefsForm rows={rows} hasEmail={Boolean(c.email)} />
      </div>
    </div>
  );
}
