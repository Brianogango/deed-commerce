import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { site } from "@/lib/site";

// TODO(before launch): Deed and its lawyer review these terms (plan §19). They only restate what the
// store already does and promises elsewhere (help centre, checkout, product pages); keep them in step
// when a policy changes. The Kiswahili needs the same review.
const T = texts({
  en: {
    title: "Terms of sale",
    crumb: "Terms",
    updated: "Last updated 12 December 2026.",
    intro: "These terms cover buying from Deed Technologies Ltd on this website. They don't take away any of your rights under Kenyan law, including the Consumer Protection Act, 2012.",
    sections: [
      ["Prices and stock", "Prices are in Kenya shillings and exclude VAT. If you need VAT on your invoice, choose “Add VAT” at checkout and 16% is added to the items. Prices and stock come from Deed's own system and are checked again when you pay: if anything changed, we tell you before you pay. A renewed laptop is sold as that exact unit, with the test results shown on its page."],
      ["Your order and payment", "Your order is confirmed once we receive payment, by M-Pesa or any other method offered at checkout. An order that isn't paid in time is cancelled and its items are released. Business accounts pay on the terms agreed with Deed. You get a receipt, and a KRA eTIMS tax invoice when you ask for one."],
      ["Collection and delivery", "Collect from a Deed shop or Deed Xpress point with your collection pass, or choose delivery. The delivery fee and usual time for your area are shown at checkout before you pay. Please check your items when you receive them."],
      ["Returns", "Deed-tested renewed laptops can be returned within 30 days for any reason, as received and with their accessories. New sealed items can be returned within 7 days if unopened. A new item that doesn't work when you get it is swapped from stock if you tell us within 7 days. Items from partners follow the terms shown on their product page."],
      ["Warranty", "Renewed laptops come with a Deed warranty, 6 months unless the product page says otherwise, and you can extend it with Deed Care+. New items carry the manufacturer's warranty, and Deed handles the claim for you. Cover starts on the day you receive the item."],
      ["Partner items and pay later", "Some items are supplied by partners and are reserved first, then paid once the partner confirms. If you choose to pay later, a licensed financing partner decides and lends under its own terms; Deed doesn't lend."],
      ["Trade-in", "A trade-in offer made online is an estimate. A technician confirms it when you bring the device in; if it differs, you can decline and take your device back."],
      ["Your details", "How we use your details is set out in our privacy notice."],
    ],
    links: "More detail is in the help centre:",
    returnsLink: "returns",
    warrantyLink: "warranty",
    deliveryLink: "collection and delivery",
    privacyLink: "privacy notice",
    questions: "Questions about these terms? Email",
  },
  sw: {
    title: "Masharti ya mauzo",
    crumb: "Masharti",
    updated: "Yamesasishwa mwisho tarehe 12 Desemba 2026.",
    intro: "Masharti haya yanahusu kununua kutoka Deed Technologies Ltd kwenye tovuti hii. Hayaondoi haki zako zozote chini ya sheria za Kenya, ikiwemo Sheria ya Kulinda Watumiaji, 2012.",
    sections: [
      ["Bei na bidhaa zilizopo", "Bei ziko kwa shilingi za Kenya bila VAT. Ukihitaji VAT kwenye ankara, chagua “Ongeza VAT” wakati wa kulipa na 16% inaongezwa kwenye bidhaa. Bei na bidhaa zilizopo zinatoka kwenye mfumo wa Deed na zinakaguliwa tena unapolipa: kikibadilika chochote, tunakuambia kabla hujalipa. Laptop iliyopimwa upya inauzwa kama kifaa hicho hasa, pamoja na matokeo ya majaribio yaliyo kwenye ukurasa wake."],
      ["Oda yako na malipo", "Oda yako inathibitishwa tukipokea malipo, kwa M-Pesa au njia nyingine inayotolewa wakati wa kulipa. Oda isiyolipwa kwa wakati inaghairiwa na bidhaa zake zinaachiliwa. Akaunti za biashara zinalipa kwa masharti yaliyokubaliwa na Deed. Unapata risiti, na ankara ya kodi ya KRA eTIMS ukiiomba."],
      ["Kuchukua na kuletewa", "Chukua kwenye duka la Deed au kituo cha Deed Xpress ukiwa na pasi yako ya kuchukua, au uchague kuletewa. Ada ya kuletewa na muda wa kawaida wa eneo lako vinaonyeshwa kabla hujalipa. Tafadhali kagua bidhaa zako unapozipokea."],
      ["Kurudisha", "Laptop zilizopimwa upya na Deed zinaweza kurudishwa ndani ya siku 30 kwa sababu yoyote, kama ulivyozipokea na pamoja na vifaa vyake. Bidhaa mpya zilizofungwa zinaweza kurudishwa ndani ya siku 7 kama hazijafunguliwa. Bidhaa mpya isiyofanya kazi unapoipokea inabadilishwa kutoka stoo ukituambia ndani ya siku 7. Bidhaa za washirika zinafuata masharti yaliyo kwenye ukurasa wa bidhaa."],
      ["Dhamana", "Laptop zilizopimwa upya zina dhamana ya Deed, miezi 6 isipokuwa ukurasa wa bidhaa useme vinginevyo, na unaweza kuiongeza kwa Deed Care+. Bidhaa mpya zina dhamana ya mtengenezaji, na Deed inashughulikia dai kwa niaba yako. Dhamana inaanza siku unapopokea bidhaa."],
      ["Bidhaa za washirika na lipa baadaye", "Baadhi ya bidhaa zinaletwa na washirika na zinahifadhiwa kwanza, kisha zinalipwa mshirika akithibitisha. Ukichagua kulipa baadaye, mshirika wa fedha mwenye leseni anaamua na kukopesha chini ya masharti yake; Deed haikopeshi."],
      ["Kubadilisha kifaa", "Bei ya kubadilisha kifaa inayotolewa mtandaoni ni makadirio. Fundi anaithibitisha ukileta kifaa; ikitofautiana, unaweza kukataa na kurudi na kifaa chako."],
      ["Taarifa zako", "Jinsi tunavyotumia taarifa zako imeelezwa kwenye taarifa yetu ya faragha."],
    ],
    links: "Maelezo zaidi yako kwenye kituo cha msaada:",
    returnsLink: "kurudisha",
    warrantyLink: "dhamana",
    deliveryLink: "kuchukua na kuletewa",
    privacyLink: "taarifa ya faragha",
    questions: "Maswali kuhusu masharti haya? Tuma barua pepe kwa",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/terms">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].intro, ...pageMeta(lang, "/terms") };
}

/** Terms of sale: what sign-in and checkout ask the customer to accept. */
export default async function TermsPage({ params }: PageProps<"/[lang]/terms">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/terms" }]} />
      <div className="prose">
        <h1 className="t-h1" style={{ margin: "8px 0 8px" }}>
          {t.title}
        </h1>
        <p className="t-small t-muted">{t.updated}</p>
        <p>{t.intro}</p>
        {t.sections.map(([heading, text]) => (
          <section key={heading}>
            <h2 className="t-h3">{heading}</h2>
            <p>{text}</p>
          </section>
        ))}
        <p>
          {t.links} <Link href="/help#returns">{t.returnsLink}</Link> · <Link href="/help#warranty">{t.warrantyLink}</Link> · <Link href="/help#collection">{t.deliveryLink}</Link> · <Link href="/privacy">{t.privacyLink}</Link>
        </p>
        <p>
          {t.questions} <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </div>
    </div>
  );
}
