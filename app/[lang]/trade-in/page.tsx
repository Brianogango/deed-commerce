import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { TradeInFlow } from "@/components/tradein/TradeInFlow";
import { getSession } from "@/lib/auth/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    title: "Trade in your laptop",
    description: "Value your laptop online in a minute, then bring it to a Deed shop or Xpress point. Get Deed store credit (+10%) or M-Pesa after inspection.",
    crumb: "Trade-in",
    h1: "Your old laptop is worth something.",
    sub: "Tell us about it and get an offer in a minute. A technician confirms it when you bring it in; take Deed store credit (+10%) or M-Pesa.",
    honest: "Honest inspection.",
    honestText: " If it's as described, the offer stands; if not, we explain the new price and you can say no.",
    wiped: "Your data is wiped.",
    wipedText: " Every trade-in is wiped before it's refurbished.",
    getOffer: "Get an offer",
    signInText: "Sign in with your phone to value your device and add photos. It takes about a minute.",
    signIn: "Sign in to start",
  },
  sw: {
    title: "Leta laptop yako ya zamani",
    description: "Pata thamani ya laptop yako mtandaoni kwa dakika moja, kisha uilete kwenye duka la Deed au kituo cha Xpress. Pata salio la duka la Deed (+10%) au M-Pesa baada ya ukaguzi.",
    crumb: "Kubadilisha",
    h1: "Laptop yako ya zamani ina thamani.",
    sub: "Tuambie kuhusu laptop yako upate bei kwa dakika moja. Fundi anaithibitisha ukiileta; chukua salio la duka la Deed (+10%) au M-Pesa.",
    honest: "Ukaguzi wa haki.",
    honestText: " Ikiwa kama ulivyoeleza, bei inabaki; vinginevyo, tunakueleza bei mpya na unaweza kukataa.",
    wiped: "Data yako inafutwa.",
    wipedText: " Kila kifaa kinacholetwa kinafutwa kabla ya kutengenezwa upya.",
    getOffer: "Pata bei",
    signInText: "Ingia kwa simu yako upate thamani ya kifaa chako na kuongeza picha. Inachukua takriban dakika moja.",
    signIn: "Ingia kuanza",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/trade-in">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/trade-in") };
}

/** Trade-in (A1.15): value a device online, then the ERP buy-back process inspects, pays and stocks it. */
export default async function TradeInPage({ params }: PageProps<"/[lang]/trade-in">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await getSession();
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/trade-in" }]} />
      <div className="split-hero" style={{ marginTop: 8 }}>
        <div className="split-copy">
          <p className="eyebrow">{t.crumb}</p>
          <h1 className="t-display">{t.h1}</h1>
          <p className="hero-sub">{t.sub}</p>
          <ul className="promises">
            <li>
              <Icon name="screwdriver-wrench" />
              <span>
                <strong>{t.honest}</strong>
                {t.honestText}
              </span>
            </li>
            <li>
              <Icon name="shield-halved" />
              <span>
                <strong>{t.wiped}</strong>
                {t.wipedText}
              </span>
            </li>
          </ul>
        </div>
        <div className="card" style={{ padding: 24 }}>
          {session ? (
            <TradeInFlow />
          ) : (
            <div className="stack-4">
              <h2 className="t-h2">{t.getOffer}</h2>
              <p className="t-body2">{t.signInText}</p>
              <Link href="/sign-in?next=/trade-in" className="btn btn-secondary btn-lg btn-block">
                {t.signIn}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
