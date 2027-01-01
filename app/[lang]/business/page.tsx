import type { Metadata } from "next";

import { submitLead } from "@/app/actions";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ApprovalsScreen, AssetsScreen, CreditScreen, QuotesScreen } from "@/components/BusinessFeatureScreens";
import { HomePhoto } from "@/components/HomePhoto";
import { QuoteForm } from "@/components/QuoteForm";
import { Icon, type IconName } from "@/components/Icon";
import { serviceTypes } from "@/lib/leads/validate";
import { BUSINESS_PHOTOS } from "@/lib/home-photos";
import { whatsappLink } from "@/lib/site";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    title: "Deed for business",
    description:
      "IT procurement for organisations in Nairobi: quotes, matched batches of tested laptops, KRA eTIMS tax invoices, and one place for warranty and repairs.",
    crumb: "Business",
    eyebrow: "Deed business",
    h1: "IT procurement without the chasing.",
    sub: "Store prices with a discount on a quotation for larger orders, approvals your auditors will like, LPOs, credit terms after your third paid order, and every device tracked by serial.",
    register: "Register your organisation",
    signIn: "Sign in to Deed Business",
    proof: ["KRA eTIMS tax invoices", "Tested, matched batches", "Pay by bank or M-Pesa", "Warranty and repairs in one place"],
    featuresEyebrow: "One portal for the whole team",
    featuresTitle: "Everything procurement asks for, already done.",
    features: [
      ["Approvals", "Thresholds, cost centres, delegation, and a second factor for every approver"],
      ["Quotes and LPOs", "Request quotes, accept them online, attach LPOs"],
      ["Credit and statements", "Limits, open invoices, statements to pay by bank or M-Pesa"],
      ["Device list", "Every device you bought from Deed by serial, its warranty status, and repairs booked in bulk"],
    ],
    stepsEyebrow: "How it works",
    stepsTitle: "From sign-up to your first delivery.",
    steps: [
      ["Register your organisation", "Your legal name and KRA PIN, which we look up for you, and a code to your phone."],
      ["Add your team", "Invite requesters and approvers, and set the amounts each one can approve."],
      ["Order, then get credit", "Pay your first orders upfront. Company credit opens after the third paid order."],
    ],
    talk: "Prefer to talk first? Get a quote",
    talkSub: "Tell us what you need and our business team will reply with a quote, usually the same working day.",
    talkPoints: ["Laptops, desktops, printers and networking", "Matched batches for new hires or a whole office", "Setup, installation and support"],
    upfront: "First orders are paid upfront; company credit becomes available after the third paid order.",
    getQuote: "Get a quote",
    portalNote: "The business portal is in English.",
  },
  sw: {
    title: "Deed kwa biashara",
    description:
      "Ununuzi wa IT kwa mashirika Nairobi: bei, makundi yanayolingana ya laptop zilizopimwa, ankara za kodi za KRA eTIMS, na sehemu moja ya dhamana na matengenezo.",
    crumb: "Biashara",
    eyebrow: "Deed biashara",
    h1: "Ununuzi wa IT bila kufuatilia kila mara.",
    sub: "Bei za duka pamoja na punguzo kwenye nukuu ya bei kwa oda kubwa, idhini ambazo wakaguzi wako watazipenda, LPO, mkopo baada ya oda yako ya tatu iliyolipwa, na kila kifaa kikifuatiliwa kwa namba ya siri.",
    register: "Sajili shirika lako",
    signIn: "Ingia kwenye Deed Business",
    proof: ["Ankara za kodi za KRA eTIMS", "Makundi yaliyopimwa yanayolingana", "Lipa kwa benki au M-Pesa", "Dhamana na matengenezo mahali pamoja"],
    featuresEyebrow: "Tovuti moja kwa timu nzima",
    featuresTitle: "Kila kitu idara ya ununuzi inachohitaji, tayari.",
    features: [
      ["Idhini", "Viwango, vituo vya gharama, kukabidhi mamlaka, na uthibitisho wa pili kwa kila anayeidhinisha"],
      ["Bei na LPO", "Omba bei, zikubali mtandaoni, ambatisha LPO"],
      ["Mkopo na taarifa za akaunti", "Vikomo, ankara zilizo wazi, taarifa za kulipa kwa benki au M-Pesa"],
      ["Orodha ya vifaa", "Kila kifaa ulichonunua Deed kwa namba ya siri, hali ya dhamana yake, na matengenezo kwa wingi"],
    ],
    stepsEyebrow: "Jinsi inavyofanya kazi",
    stepsTitle: "Kutoka usajili hadi uwasilishaji wako wa kwanza.",
    steps: [
      ["Sajili shirika lako", "Jina rasmi na PIN ya KRA, ambayo tunakutafutia, na nambari kwenye simu yako."],
      ["Ongeza timu yako", "Alika wanaoomba na wanaoidhinisha, na weka kiasi ambacho kila mmoja anaweza kuidhinisha."],
      ["Agiza, kisha upate mkopo", "Lipa oda zako za kwanza mapema. Mkopo wa kampuni unafunguka baada ya oda ya tatu iliyolipwa."],
    ],
    talk: "Ungependa kuongea kwanza? Pata bei",
    talkSub: "Tuambie unachohitaji na timu yetu ya biashara itakujibu kwa bei, kwa kawaida siku hiyo hiyo ya kazi.",
    talkPoints: ["Laptop, kompyuta za mezani, printa na mitandao", "Makundi yanayolingana kwa wafanyakazi wapya au ofisi nzima", "Usanidi, ufungaji na msaada"],
    upfront: "Oda za kwanza zinalipwa mapema; mkopo wa kampuni unapatikana baada ya oda ya tatu iliyolipwa.",
    getQuote: "Pata bei",
    portalNote: "Tovuti ya biashara iko kwa Kiingereza.",
  },
});

const PROOF_ICONS: IconName[] = ["shield-halved", "laptop", "wallet", "screwdriver-wrench"];
// In the order of t.features: its photo with one moment from the portal screen it names over it, its icon, and that screen's page.
// Signed-out visitors land on Deed Business sign-in, which offers registration, then go on to the page.
const FEATURE_ART = [
  { Screen: ApprovalsScreen, photo: BUSINESS_PHOTOS.approvals, icon: "check", href: "/b/approvals" },
  { Screen: QuotesScreen, photo: BUSINESS_PHOTOS.quotes, icon: "comment", href: "/b/quotations" },
  { Screen: CreditScreen, photo: BUSINESS_PHOTOS.credit, icon: "credit-card", href: "/b/credit" },
  { Screen: AssetsScreen, photo: BUSINESS_PHOTOS.assets, icon: "table-cells-large", href: "/b/devices" },
] as const;

export async function generateMetadata({ params }: PageProps<"/[lang]/business">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return {
    title: T[lang].title,
    description: T[lang].description,
    ...pageMeta(lang, "/business"),
  };
}

/**
 * Business landing (A1.14): a photo-led page in the home page's style. A photo hero with the
 * register and sign-in links, what the portal does (one photo each), how sign-up works, and a
 * quote request into the ERP CRM for organisations that want to talk first.
 */
export default async function BusinessPage({ params }: PageProps<"/[lang]/business">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const action = submitLead.bind(null, "business", "/business");
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/business" }]} />

      <section className="lp-hero" aria-labelledby="lp-title">
        <HomePhoto photo={BUSINESS_PHOTOS.hero} sizes="(max-width: 1240px) 100vw, 1240px" className="lp-hero-photo" priority />
        <div className="lp-hero-copy">
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="lp-hero-title" id="lp-title">
            {t.h1}
          </h1>
          <p className="lp-hero-sub">{t.sub}</p>
          <div className="lp-hero-actions">
            <a href="/b/register" className="btn btn-light btn-lg">
              {t.register} <Icon name="arrow-right" />
            </a>
            <a href="/b/sign-in" className="lp-hero-link">
              {t.signIn}
            </a>
          </div>
          {lang === "sw" ? <p className="lp-hero-note">{t.portalNote}</p> : null}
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

      <section className="section" aria-labelledby="lp-features">
        <div className="lp-head">
          <p className="eyebrow">{t.featuresEyebrow}</p>
          <h2 className="t-h2" id="lp-features">
            {t.featuresTitle}
          </h2>
        </div>
        <ul className="lp-features">
          {t.features.map(([title, text], i) => {
            const art = FEATURE_ART[i] ?? FEATURE_ART[0];
            return (
              <li key={title} className="lp-feature">
                <Link href={art.href} className="lp-feature-link" prefetch={false}>
                <span className="lp-feature-art lp-feature-art--screen" aria-hidden="true">
                  <HomePhoto photo={art.photo} sizes="(max-width: 900px) 90vw, 300px" />
                  <span className="fx-tint" />
                  <art.Screen lang={lang} />
                  <span className="lp-feature-icon">
                    <Icon name={art.icon} />
                  </span>
                </span>
                <span className="lp-feature-text">
                  <strong>{title}</strong>
                  <span>{text}</span>
                </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="section" aria-labelledby="lp-steps">
        <div className="lp-head">
          <p className="eyebrow">{t.stepsEyebrow}</p>
          <h2 className="t-h2" id="lp-steps">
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

      <section className="section lp-quote" aria-labelledby="lp-talk" id="quote">
        <div className="lp-quote-side">
          <HomePhoto photo={BUSINESS_PHOTOS.talk} sizes="(max-width: 900px) 100vw, 560px" className="lp-quote-photo" />
          <div className="lp-quote-copy">
            <h2 className="lp-quote-title" id="lp-talk">
              {t.talk}
            </h2>
            <p>{t.talkSub}</p>
            <ul>
              {t.talkPoints.map((p) => (
                <li key={p}>
                  <Icon name="check" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="card form-card lp-quote-form">
          <p className="t-small t-muted" style={{ margin: "0 0 18px" }}>
            {t.upfront}
          </p>
          <QuoteForm
            action={action}
            business
            serviceTypes={serviceTypes("business")}
            submitLabel={t.getQuote}
            whatsappHref={whatsappLink("Hello Deed, I'd like a business quote.")}
            icons={{
              check: <Icon name="check" />,
              alert: <Icon name="exclamation" />,
            }}
          />
        </div>
      </section>
    </div>
  );
}
