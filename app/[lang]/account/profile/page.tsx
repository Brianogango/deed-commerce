import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { WelcomeForm } from "@/components/auth/WelcomeForm";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };

export default async function ProfilePage() {
  const session = await requireSession("/account/profile");
  const c = session.customer;
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/profile" />
      <div className="card" style={{ maxWidth: 520, padding: 24 }}>
        <h2 className="t-h3">Your details</h2>
        <p className="t-small t-muted" style={{ margin: "4px 0 16px" }}>
          Signed in with {maskPhone(c.phone)}. To change your number, visit a Deed shop with your ID; warranties stay with the serial and receipt.
        </p>
        <p className="t-small" style={{ marginBottom: 12 }}>
          <Link href="/account/messages">Message preferences ›</Link> · <Link href="/account/saved">Saved items and price alerts ›</Link>
        </p>
        <WelcomeForm next="/account/profile" name={session.fullAccess ? [c.firstName, c.lastName].filter(Boolean).join(" ") : c.firstName ?? ""} email={session.fullAccess ? (c.email ?? undefined) : undefined} />
      </div>
    </div>
  );
}
