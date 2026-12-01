import type { Metadata } from "next";

import { submitLead } from "@/app/actions";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { QuoteForm } from "@/components/QuoteForm";
import { Icon } from "@/components/Icon";
import { serviceTypes } from "@/lib/leads/validate";
import { whatsappLink } from "@/lib/site";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    title: "Deed for business",
    description: "IT procurement for organisations in Nairobi: quotes, matched batches of tested laptops, KRA eTIMS tax invoices, and one place for warranty and repairs.",
    crumb: "Business",
    eyebrow: "Deed business",
    h1: "IT procurement without the chasing.",
    sub: "Contract prices, approvals your auditors will like, LPOs, credit terms after your third paid order, and every device tracked by serial.",
    register: "Register your organisation",
    signIn: "Sign in to Deed Business ›",
    features: [
      ["Approvals", "Thresholds, cost centres, delegation, and a second factor for every approver"],
      ["Quotes and LPOs", "Request quotes, accept them online, attach LPOs"],
      ["Credit and statements", "Limits, open invoices, statements to pay by bank or M-Pesa"],
      ["Asset registry", "Devices by serial, warranty status, bulk repairs"],
    ],
    talk: "Prefer to talk first? Get a quote",
    upfront: "First orders are paid upfront; company credit becomes available after the third paid order.",
    getQuote: "Get a quote",
    portalNote: "The business portal is in English.",
  },
  sw: {
    title: "Deed kwa biashara",
    description: "Ununuzi wa IT kwa mashirika Nairobi: bei, makundi yanayolingana ya laptop zilizopimwa, ankara za kodi za KRA eTIMS, na sehemu moja ya dhamana na matengenezo.",
    crumb: "Biashara",
    eyebrow: "Deed biashara",
    h1: "Ununuzi wa IT bila kufuatilia kila mara.",
    sub: "Bei za mkataba, idhini ambazo wakaguzi wako watazipenda, LPO, mkopo baada ya oda yako ya tatu iliyolipwa, na kila kifaa kikifuatiliwa kwa namba ya siri.",
    register: "Sajili shirika lako",
    signIn: "Ingia kwenye Deed Business ›",
    features: [
      ["Idhini", "Viwango, vituo vya gharama, kukabidhi mamlaka, na uthibitisho wa pili kwa kila anayeidhinisha"],
      ["Bei na LPO", "Omba bei, zikubali mtandaoni, ambatisha LPO"],
      ["Mkopo na taarifa za akaunti", "Vikomo, ankara zilizo wazi, taarifa za kulipa kwa benki au M-Pesa"],
      ["Rejista ya vifaa", "Vifaa kwa namba ya siri, hali ya dhamana, matengenezo kwa wingi"],
    ],
    talk: "Ungependa kuongea kwanza? Pata bei",
    upfront: "Oda za kwanza zinalipwa mapema; mkopo wa kampuni unapatikana baada ya oda ya tatu iliyolipwa.",
    getQuote: "Pata bei",
    portalNote: "Tovuti ya biashara iko kwa Kiingereza.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/business">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/business") };
}

/**
 * Business landing (A1.14). Phase 1: a quote request into the ERP CRM, in the
 * page's final layout. Online registration (legal name, KRA PIN, phone code),
 * approvers and company credit arrive with the business portal in Phase 3.
 */
export default async function BusinessPage({ params }: PageProps<"/[lang]/business">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const action = submitLead.bind(null, "business", "/business");
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/business" }]} />
      <section className="split-hero">
        <div className="split-copy">
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="t-display">{t.h1}</h1>
          <p className="hero-sub">
            {t.sub}
          </p>
          <div className="action-row">
            <a href="/b/register" className="btn btn-secondary btn-lg">
              {t.register}
            </a>
            <a href="/b/sign-in" className="text-link">
              {t.signIn}
            </a>
            {lang === "sw" ? <span className="t-small t-muted">{t.portalNote}</span> : null}
          </div>
          <ul className="feature-cards">
            {t.features.map(([title, text]) => (
              <li key={title} className="card">
                <strong>{title}</strong>
                <span className="t-small t-muted">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card form-card" id="quote">
          <h2 className="t-h3">{t.talk}</h2>
          <p className="t-small t-muted" style={{ margin: "4px 0 18px" }}>
            {t.upfront}
          </p>
          <QuoteForm
            action={action}
            business
            serviceTypes={serviceTypes("business")}
            submitLabel={t.getQuote}
            whatsappHref={whatsappLink("Hello Deed, I'd like a business quote.")}
            icons={{ check: <Icon name="check" />, alert: <Icon name="exclamation" /> }}
          />
        </div>
      </section>
    </div>
  );
}
