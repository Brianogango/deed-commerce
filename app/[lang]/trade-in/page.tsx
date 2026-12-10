import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HomePhoto } from "@/components/HomePhoto";
import { Icon, type IconName } from "@/components/Icon";
import { TradeInFlow } from "@/components/tradein/TradeInFlow";
import { getSession } from "@/lib/auth/session";
import { TRADEIN_PHOTOS } from "@/lib/home-photos";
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
    cta: "Get an offer",
    proof: ["An offer in a minute", "Store credit +10% or M-Pesa", "Your data wiped", "You can always say no"],
    stepsEyebrow: "How it works",
    stepsTitle: "Three steps, no haggling.",
    steps: [
      ["Describe it", "Model, condition and a few photos. You see the offer straight away."],
      ["Bring it in", "To a Deed shop or Xpress point. A technician checks it against what you told us."],
      ["Get paid", "Deed store credit with 10% more, or M-Pesa. Your choice."],
    ],
    honest: "Honest inspection",
    honestText: "If it's as described, the offer stands. If not, we explain the new price and you can say no and take it home.",
    wiped: "Your data is wiped",
    wipedText: "Every trade-in is wiped before it's refurbished, so nothing of yours goes to the next owner.",
    getOffer: "Get an offer",
    worth: "What's yours worth?",
    signInText: "Sign in with your phone to value your device and add photos. It takes about a minute.",
    signIn: "Sign in to start",
    privateNote: "Your offer and photos stay in your account and go only to Deed's technicians, by private links.",
  },
  sw: {
    title: "Leta laptop yako ya zamani",
    description: "Pata thamani ya laptop yako mtandaoni kwa dakika moja, kisha uilete kwenye duka la Deed au kituo cha Xpress. Pata salio la duka la Deed (+10%) au M-Pesa baada ya ukaguzi.",
    crumb: "Kubadilisha",
    h1: "Laptop yako ya zamani ina thamani.",
    sub: "Tuambie kuhusu laptop yako upate bei kwa dakika moja. Fundi anaithibitisha ukiileta; chukua salio la duka la Deed (+10%) au M-Pesa.",
    cta: "Pata bei",
    proof: ["Bei kwa dakika moja", "Salio la duka +10% au M-Pesa", "Data yako inafutwa", "Unaweza kukataa wakati wowote"],
    stepsEyebrow: "Jinsi inavyofanya kazi",
    stepsTitle: "Hatua tatu, bila kujadiliana bei.",
    steps: [
      ["Ieleze", "Modeli, hali yake na picha chache. Unaona bei papo hapo."],
      ["Ilete", "Kwenye duka la Deed au kituo cha Xpress. Fundi anaikagua dhidi ya ulichotueleza."],
      ["Lipwa", "Salio la duka la Deed lenye 10% zaidi, au M-Pesa. Uamuzi ni wako."],
    ],
    honest: "Ukaguzi wa haki",
    honestText: "Ikiwa kama ulivyoeleza, bei inabaki. Vinginevyo, tunakueleza bei mpya na unaweza kukataa na kuirudisha nyumbani.",
    wiped: "Data yako inafutwa",
    wipedText: "Kila kifaa kinacholetwa kinafutwa kabla ya kutengenezwa upya, kwa hivyo hakuna chako kinachomfikia mmiliki anayefuata.",
    getOffer: "Pata bei",
    worth: "Yako ina thamani gani?",
    signInText: "Ingia kwa simu yako upate thamani ya kifaa chako na kuongeza picha. Inachukua takriban dakika moja.",
    signIn: "Ingia kuanza",
    privateNote: "Bei na picha zako zinabaki kwenye akaunti yako na zinatumwa kwa mafundi wa Deed pekee, kwa viungo vya siri.",
  },
});

const PROOF_ICONS: IconName[] = ["clock", "wallet", "shield-halved", "check"];

export async function generateMetadata({ params }: PageProps<"/[lang]/trade-in">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/trade-in") };
}

/**
 * Trade-in (A1.15): value a device online, then the ERP buy-back process inspects, pays and stocks it.
 * Photo-led like the home page. The valuation itself needs a signed-in customer (TradeInFlow), as before.
 */
export default async function TradeInPage({ params }: PageProps<"/[lang]/trade-in">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await getSession();
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/trade-in" }]} />

      <section className="lp-hero" aria-labelledby="ti-title">
        <HomePhoto photo={TRADEIN_PHOTOS.hero} sizes="(max-width: 1240px) 100vw, 1240px" className="lp-hero-photo" priority />
        <div className="lp-hero-copy">
          <p className="eyebrow">{t.crumb}</p>
          <h1 className="lp-hero-title" id="ti-title">
            {t.h1}
          </h1>
          <p className="lp-hero-sub">{t.sub}</p>
          <div className="lp-hero-actions">
            <a href="#offer" className="btn btn-light btn-lg">
              {t.cta} <Icon name="arrow-right" />
            </a>
          </div>
        </div>
        <ul className="lp-proof">
          {t.proof.map((p, i) => (
            <li key={p}>
              <Icon name={PROOF_ICONS[i] ?? "check"} />
              {p}
            </li>
          ))}
        </ul>
      </section>

      <section className="section" aria-labelledby="ti-steps">
        <div className="lp-head">
          <p className="eyebrow">{t.stepsEyebrow}</p>
          <h2 className="t-h2" id="ti-steps">
            {t.stepsTitle}
          </h2>
        </div>
        <ol className="lp-steps">
          {t.steps.map(([title, text], i) => (
            <li key={title}>
              <span className="lp-step-n" aria-hidden="true">
                {i + 1}
              </span>
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="section" aria-label={`${t.honest}, ${t.wiped}`}>
        <ul className="lp-features lp-features-2">
          {(
            [
              [t.honest, t.honestText, TRADEIN_PHOTOS.inspect, "screwdriver-wrench"],
              [t.wiped, t.wipedText, TRADEIN_PHOTOS.wipe, "shield-halved"],
            ] as const
          ).map(([title, text, photo, icon]) => (
            <li key={title} className="lp-feature">
              <span className="lp-feature-art" aria-hidden="true">
                <HomePhoto photo={photo} sizes="(max-width: 900px) 90vw, 600px" />
                <span className="lp-feature-icon">
                  <Icon name={icon} />
                </span>
              </span>
              <span className="lp-feature-text">
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section lp-quote" id="offer" aria-labelledby="ti-offer">
        <div className="lp-quote-side">
          <HomePhoto photo={TRADEIN_PHOTOS.offer} sizes="(max-width: 900px) 100vw, 560px" className="lp-quote-photo" />
          <div className="lp-quote-copy">
            <h2 className="lp-quote-title" id="ti-offer">
              {t.worth}
            </h2>
            <p>{t.sub}</p>
            <ul>
              <li>
                <Icon name="shield-halved" />
                {t.privateNote}
              </li>
            </ul>
          </div>
        </div>
        <div className="card lp-quote-form" style={{ padding: 24, alignSelf: session ? "stretch" : "center" }}>
          {session ? (
            <TradeInFlow />
          ) : (
            <div className="stack-4">
              <h3 className="t-h2">{t.getOffer}</h3>
              <p className="t-body2">{t.signInText}</p>
              <Link href="/sign-in?next=/trade-in" className="btn btn-secondary btn-lg btn-block">
                {t.signIn}
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
