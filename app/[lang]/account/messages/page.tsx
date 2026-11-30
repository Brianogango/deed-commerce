import type { Metadata } from "next";

import { AccountHeader } from "@/components/AccountTabs";
import { MessagePrefsForm } from "@/components/MessagePrefsForm";
import { requireSession } from "@/lib/auth/session";
import { CHANNELS, resolvePrefs, TOPICS } from "@/lib/messages";

export const metadata: Metadata = { title: "Messages", robots: { index: false } };

/** Message preferences by channel (A3.11). */
export default async function MessagesPage() {
  const session = await requireSession("/account/messages");
  const c = session.customer;
  const prefs = resolvePrefs(c.messagePrefs, c.marketingConsent);
  const rows = TOPICS.map((t) => ({ id: t.id, label: t.label, locked: "locked" in t && Boolean(t.locked), consent: "consent" in t && Boolean(t.consent), allowed: [...("only" in t ? t.only : CHANNELS)], on: prefs[t.id] }));
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/profile" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h3" style={{ marginBottom: 12 }}>
          Messages
        </h2>
        <MessagePrefsForm rows={rows} hasEmail={Boolean(c.email)} />
      </div>
    </div>
  );
}
