import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { Icon } from "@/components/Icon";
import { SavedRow } from "@/components/saved/SavedRow";
import { getSession } from "@/lib/auth/session";
import { GuestSaved } from "@/components/saved/GuestSaved";
import { isMockMode } from "@/lib/erp/client";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { savedItems } from "@/lib/saved";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Saved items",
    heading: "Saved",
    grade: "Grade",
    gone: "Item no longer listed",
    empty: "Tap the heart on anything you like. You can ask us to text you when its price drops.",
    alerts: "Price alerts come by SMS.",
    prefs: "Message preferences",
  },
  sw: {
    title: "Vitu ulivyohifadhi",
    heading: "Vilivyohifadhiwa",
    grade: "Daraja",
    gone: "Bidhaa haipo tena dukani",
    empty: "Gusa moyo kwenye chochote unachopenda. Unaweza kutuomba tukutumie SMS bei yake ikishuka.",
    alerts: "Arifa za bei huja kwa SMS.",
    prefs: "Mapendeleo ya ujumbe",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/saved">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Saved items and price alerts (A3.11). */
export default async function SavedPage({ params }: PageProps<"/[lang]/account/saved">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await getSession();
  // Guests: what they saved in this browser, with sign-in offered to keep it and get price alerts.
  if (!session) return <GuestSaved heart={<Icon name="heart" />} />;
  const items = await savedItems(session.customerId);
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/saved" />
      <div className="card" style={{ maxWidth: 720, padding: 24 }}>
        <h2 className="t-h3">{t.heading}</h2>
        {items.length ? (
          <ul className="saved-list">
            {items.map((i) => (
              <SavedRow
                key={i.row.id}
                id={i.row.erpProductId}
                name={i.product ? (i.product.unit ? `${i.product.name.split(" — ")[0]} · ${t.grade} ${i.product.unit.passport.grade}` : i.product.name) : t.gone}
                href={i.href}
                price={i.price}
                savedPrice={i.row.savedPrice}
                alertBelow={i.row.alertBelow}
                available={i.available}
                mock={mock}
                cart={<Icon name="cart-shopping" />}
                icon={<Icon name="laptop" />}
              />
            ))}
          </ul>
        ) : (
          <EmptyState icon="heart">{t.empty}</EmptyState>
        )}
        <p className="t-small t-muted" style={{ marginTop: 14 }}>
          {t.alerts} <Link href="/account/messages">{t.prefs}</Link>
        </p>
      </div>
    </div>
  );
}
