import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { WarrantyCheckForm } from "@/components/lookup/WarrantyCheckForm";
import { isMockMode } from "@/lib/erp/client";
import { MOCK_SERIALS } from "@/lib/erp/warranty-check";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

import { checkWarrantyAction } from "./actions";

const T = texts({
  en: {
    title: "Warranty check: is my Deed laptop covered?",
    description: "Enter the serial number of a laptop or desktop bought from Deed to see whether it's under warranty and until when.",
    crumb: "Warranty check",
    eyebrow: "Warranty",
    h1: "Is it still covered?",
    sub: "Enter the serial number of a machine bought from Deed. You'll see its cover and the dates, nothing about who bought it.",
    certificate: "Bought it? Your certificate is in your account",
    claim: "Something wrong? Book a warranty repair ↗",
    claimNote: "Repairs covered by the warranty are free. We confirm cover when the device arrives.",
    privacyTitle: "What this check shows",
    privacy: "Only the cover, the product and the dates. The certificate, with the buyer's name and invoice, opens only from the buyer's own account with their confirmed phone number.",
    terms: "Making a claim",
    termsText: "Renewed machines: our workshop repairs or replaces it at no charge. New items: we take the claim to the manufacturer for you and keep you updated by SMS.",
    termsLink: "How claims work",
    test: "Test site: try",
  },
  sw: {
    title: "Kuangalia dhamana: je, laptop yangu ya Deed ina dhamana?",
    description: "Andika namba ya serial ya laptop au kompyuta uliyonunua kutoka Deed uone kama ina dhamana na hadi lini.",
    crumb: "Kuangalia dhamana",
    eyebrow: "Dhamana",
    h1: "Je, bado ina dhamana?",
    sub: "Andika namba ya serial ya mashine iliyonunuliwa kutoka Deed. Utaona dhamana yake na tarehe, hakuna kuhusu aliyeinunua.",
    certificate: "Uliinunua? Cheti chako kiko kwenye akaunti yako",
    claim: "Kuna tatizo? Weka miadi ya matengenezo ya dhamana ↗",
    claimNote: "Matengenezo yanayolipwa na dhamana ni bure. Tunathibitisha dhamana kifaa kikifika.",
    privacyTitle: "Ukaguzi huu unaonyesha nini",
    privacy: "Dhamana, bidhaa na tarehe tu. Cheti, chenye jina la mnunuzi na ankara, kinafunguka tu kutoka kwenye akaunti ya mnunuzi mwenyewe kwa namba yake ya simu iliyothibitishwa.",
    terms: "Kuweka dai",
    termsText: "Mashine zilizopimwa upya: karakana yetu inaitengeneza au kuibadilisha bila malipo. Bidhaa mpya: tunapeleka dai kwa mtengenezaji kwa niaba yako na kukujulisha kwa SMS.",
    termsLink: "Jinsi madai yanavyoshughulikiwa",
    test: "Test site: try",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/warranty">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/warranty") };
}

/**
 * Public warranty check (A3.5): anyone with the serial sees whether the machine
 * is covered and until when. The certificate itself, which names the buyer,
 * stays behind the buyer's verified number (/account/warranty).
 */
export default async function WarrantyCheckPage({ params }: PageProps<"/[lang]/warranty">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const next = (
    <>
      <div className="action-row">
        <Link className="btn btn-outline" href="/account/warranty">
          {t.certificate}
        </Link>
        <a className="text-link" href="/api/portal?to=repair_new&back=/warranty">
          {t.claim}
        </a>
      </div>
      <p className="t-small t-muted">{t.claimNote}</p>
    </>
  );
  return (
    <div className="container lookup-page">
      <Breadcrumbs items={[{ name: t.crumb, href: "/warranty" }]} />
      <div className="lookup-grid">
        <div>
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="t-h1" style={{ margin: "6px 0 8px" }}>
            {t.h1}
          </h1>
          <p className="hero-sub" style={{ marginBottom: 20 }}>
            {t.sub}
          </p>
          <WarrantyCheckForm
            action={checkWarrantyAction}
            next={next}
            icons={{ search: <Icon name="magnifying-glass" />, covered: <Icon name="shield-halved" />, notCovered: <Icon name="circle-exclamation" />, alert: <Icon name="circle-exclamation" /> }}
          />
          {isMockMode() ? (
            <p className="t-small t-muted" style={{ marginTop: 12 }}>
              {t.test} {Object.keys(MOCK_SERIALS).join(", ")}.
            </p>
          ) : null}
        </div>
        <aside className="lookup-aside">
          <div className="card">
            <h2 className="t-h3">{t.privacyTitle}</h2>
            <p className="t-small t-body2">{t.privacy}</p>
          </div>
          <div className="card">
            <h2 className="t-h3">{t.terms}</h2>
            <p className="t-small t-body2">{t.termsText}</p>
            <Link className="text-link t-small" href="/help#warranty">
              {t.termsLink} ›
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
