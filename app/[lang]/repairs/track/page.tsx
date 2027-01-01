import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { RepairTrackForm } from "@/components/lookup/RepairTrackForm";
import { getSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/erp/client";
import { MOCK_TRACK_SAMPLE } from "@/lib/erp/repairs";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { nationalPhone } from "@/lib/phone";
import { site } from "@/lib/site";

import { trackRepairAction } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Track a repair",
    description: "Follow your laptop or desktop repair at Deed: enter the job number from your receipt and your phone number to see where it is.",
    crumbRepairs: "Repairs",
    crumbTrack: "Track a repair",
    eyebrow: "Repairs",
    h1: "Where's my repair?",
    sub: "Enter the job number from your repair receipt and the phone number you gave when you left the device.",
    signedIn: "Signed in? All your repairs are in your account, with quotes to approve.",
    yourRepairs: "Your repairs",
    signIn: "Sign in to see all your repairs",
    whyPhone: "Why the phone number?",
    whyPhoneText: "So only you can follow your repair. We show the device, its progress and the quote; never your name or contact details.",
    book: "Need a repair? See prices and book",
    test: (n: string, p: string) => `Test site: try ${n} with ${p}, or book one and track its number.`,
  },
  sw: {
    title: "Fuatilia matengenezo",
    description: "Fuatilia matengenezo ya laptop au kompyuta yako kwa Deed: andika namba ya kazi kutoka kwenye risiti yako na namba yako ya simu uone yalipofikia.",
    crumbRepairs: "Matengenezo",
    crumbTrack: "Fuatilia matengenezo",
    eyebrow: "Matengenezo",
    h1: "Matengenezo yangu yamefikia wapi?",
    sub: "Andika namba ya kazi kutoka kwenye risiti yako ya matengenezo na namba ya simu uliyotoa ulipoacha kifaa.",
    signedIn: "Umeingia? Matengenezo yako yote yako kwenye akaunti yako, pamoja na bei za kuidhinisha.",
    yourRepairs: "Matengenezo yako",
    signIn: "Ingia uone matengenezo yako yote",
    whyPhone: "Kwa nini namba ya simu?",
    whyPhoneText: "Ili wewe tu uweze kufuatilia matengenezo yako. Tunaonyesha kifaa, maendeleo yake na bei; kamwe si jina lako wala mawasiliano yako.",
    book: "Unahitaji matengenezo? Angalia bei na uweke miadi",
    test: (n: string, p: string) => `Test site: try ${n} with ${p}, or book one and track its number.`,
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/repairs/track">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/repairs/track") };
}

/**
 * Public repair tracking (A1.16): the job number from the receipt plus the
 * phone number the repair was booked with. Read live from the ERP; the store
 * never stores a repair.
 */
export default async function TrackRepairPage({ params }: PageProps<"/[lang]/repairs/track">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await getSession();
  // Prefill only a confirmed number (§9: a possibly recycled number isn't the customer's yet).
  const phone = session?.fullAccess && session.customer.phone ? nationalPhone(session.customer.phone).replace(/^0/, "") : undefined;
  return (
    <div className="container lookup-page">
      <Breadcrumbs items={[{ name: t.crumbRepairs, href: "/repairs" }, { name: t.crumbTrack, href: "/repairs/track" }]} />
      <div className="lookup-grid">
        <div>
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="t-h1" style={{ margin: "6px 0 8px" }}>
            {t.h1}
          </h1>
          <p className="hero-sub" style={{ marginBottom: 20 }}>
            {t.sub}
          </p>
          <RepairTrackForm
            action={trackRepairAction}
            defaultPhone={phone}
            whatsapp={`https://wa.me/${site.whatsapp}`}
            icons={{ search: <Icon name="magnifying-glass" />, check: <Icon name="check" />, alert: <Icon name="circle-exclamation" />, whatsapp: <Icon name="whatsapp" /> }}
          />
          {isMockMode() ? (
            <p className="t-small t-muted" style={{ marginTop: 12 }}>
              {t.test(MOCK_TRACK_SAMPLE.number, nationalPhone(MOCK_TRACK_SAMPLE.phone))}
            </p>
          ) : null}
        </div>
        <aside className="lookup-aside">
          <div className="card">
            {session ? (
              <>
                <p className="t-small t-body2">{t.signedIn}</p>
                <Link className="btn btn-outline btn-sm" href="/account/repairs">
                  {t.yourRepairs}
                </Link>
              </>
            ) : (
              <Link className="text-link t-small" href={`/sign-in?next=${encodeURIComponent("/account/repairs")}`}>
                {t.signIn} ›
              </Link>
            )}
          </div>
          <div className="card">
            <h2 className="t-h3">{t.whyPhone}</h2>
            <p className="t-small t-body2">{t.whyPhoneText}</p>
          </div>
          <Link className="text-link t-small" href="/repairs">
            {t.book} ›
          </Link>
        </aside>
      </div>
    </div>
  );
}
