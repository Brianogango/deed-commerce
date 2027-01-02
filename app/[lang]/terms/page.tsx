import { loadStoreProfile } from "@/lib/store-profile";
import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { seller } from "@/lib/seller";
import { site } from "@/lib/site";

// Live while Deed's lawyer reviews them (plan §19): the page says so. They restate what the store
// already does and promises elsewhere (help centre, checkout, product pages); keep them in step when a
// policy changes, in both languages. The seller's name comes from LEGAL_NAME (lib/site.ts).
const T = texts({
  en: {
    title: "Terms of sale",
    crumb: "Terms",
    updated: "Last updated 1 January 2027.",
    review: "These terms are waiting for review by Deed's lawyer; the wording may change. Your rights under Kenyan law apply in full either way.",
    intro: (name: string) => `These terms cover buying from ${name} on this website. They don't take away any of your rights under Kenyan law, including the Consumer Protection Act, 2012.`,
    whoTitle: "Who you are buying from",
    registration: "Company registration number",
    sections: [
      ["Prices and stock", "Prices are in Kenya shillings and exclude VAT. If you need VAT on your invoice, choose “Add VAT” at checkout and 16% is added to the items. Prices and stock come from Deed's own system and are checked again when you pay: if anything changed, we tell you before you pay. A renewed laptop is sold as that exact unit, with the test results shown on its page."],
      ["Your order and payment", "Your order is confirmed once we receive payment, by M-Pesa or any other method offered at checkout. An order that isn't paid in time is cancelled and its items are released. Business accounts pay on the terms agreed with Deed. You get a copy of your order with its prices by email, or at the link in our SMS, and a KRA eTIMS tax invoice for every sale."],
      ["Collection and delivery", "Collect from a Deed shop or Deed Xpress point with your collection pass, or choose delivery. The delivery fee and usual time for your area are shown at checkout before you pay. Please check your items when you receive them."],
      ["Returns", "Deed-tested renewed laptops can be returned within {renewedDays} days for any reason, as received and with their accessories. New sealed items can be returned within {newDays} days if unopened. A new item that doesn't work when you get it is swapped from stock if you tell us within {newDays} days. Items from partners follow the terms shown on their product page. All of this is on top of your rights in law when an item is faulty or not as described."],
      ["Warranty", "Renewed laptops come with a Deed warranty, 6 months unless the product page says otherwise, and you can extend it with Deed Care+. New items carry the warranty shown on the product page, from the manufacturer or from Deed, and Deed handles the claim for you either way. Cover starts on the day you receive the item."],
      ["Partner items and pay later", "Some items are supplied by partners and are reserved first, then paid once the partner confirms. If you choose to pay later, a licensed financing partner decides and lends under its own terms; Deed doesn't lend."],
      ["Trade-in", "A trade-in offer made online is an estimate. A technician confirms it when you bring the device in; if it differs, you can decline and take your device back."],
      ["Your account", "You sign in with your own phone number, email, passkey or Google account. Keep your sign-in to yourself and tell us straight away if you think someone else used it; you can lock your account from any security message we send. We may suspend an account used for fraud or abuse."],
      ["Mistakes in prices or listings", "If an item is listed at a clearly wrong price or with wrong details, we tell you before you pay. If we only notice after you paid, you choose: pay the correct price or cancel and get a full refund to the way you paid."],
      ["Card payments", "Card payments are taken by Pesapal on its own secure page. Deed never sees your full card number."],
      ["Lipa Pole Pole", "Lipa Pole Pole lets you save toward an item by M-Pesa, with no interest and no credit check. Your savings are held by Deed as a refundable deposit until the item is paid in full. The plan's own terms, including what happens if the price changes or you cancel, are shown before you start and apply to that plan."],
      ["Reviews", "Reviews must be your honest experience of an item you bought. We check every review before it shows and don't publish ones that are abusive, off-topic, contain personal details or advertise. We never edit a review to change its meaning."],
      ["Our responsibility", "We are responsible for what we sell and for our service, as Kenyan law sets out. We aren't responsible for losses we couldn't reasonably foresee, or for data left on a device you return or trade in, so back it up and remove it first. Nothing in these terms limits liability that the law doesn't allow us to limit."],
      ["Complaints and the law", "Tell us first, by email, phone or WhatsApp, and we'll try to put things right. These terms are governed by the laws of Kenya, and the courts of Kenya decide any dispute. You can also contact the Competition Authority of Kenya about consumer matters."],
      ["Your details", "How we use your details is set out in our privacy policy."],
    ],
    links: "More detail is in the help centre:",
    returnsLink: "returns",
    warrantyLink: "warranty",
    deliveryLink: "collection and delivery",
    privacyLink: "privacy policy",
    questions: "Questions about these terms? Email",
  },
  sw: {
    title: "Masharti ya mauzo",
    crumb: "Masharti",
    updated: "Yamesasishwa mwisho tarehe 1 Januari 2027.",
    review: "Masharti haya yanasubiri kukaguliwa na wakili wa Deed; maneno yanaweza kubadilika. Haki zako chini ya sheria za Kenya zinatumika kikamilifu hata hivyo.",
    intro: (name: string) => `Masharti haya yanahusu kununua kutoka ${name} kwenye tovuti hii. Hayaondoi haki zako zozote chini ya sheria za Kenya, ikiwemo Sheria ya Kulinda Watumiaji, 2012.`,
    whoTitle: "Unanunua kutoka kwa nani",
    registration: "Namba ya usajili wa kampuni",
    sections: [
      ["Bei na bidhaa zilizopo", "Bei ziko kwa shilingi za Kenya bila VAT. Ukihitaji VAT kwenye ankara, chagua “Ongeza VAT” wakati wa kulipa na 16% inaongezwa kwenye bidhaa. Bei na bidhaa zilizopo zinatoka kwenye mfumo wa Deed na zinakaguliwa tena unapolipa: kikibadilika chochote, tunakuambia kabla hujalipa. Laptop iliyopimwa upya inauzwa kama kifaa hicho hasa, pamoja na matokeo ya majaribio yaliyo kwenye ukurasa wake."],
      ["Oda yako na malipo", "Oda yako inathibitishwa tukipokea malipo, kwa M-Pesa au njia nyingine inayotolewa wakati wa kulipa. Oda isiyolipwa kwa wakati inaghairiwa na bidhaa zake zinaachiliwa. Akaunti za biashara zinalipa kwa masharti yaliyokubaliwa na Deed. Unapata nakala ya oda yako ikiwa na bei zake kwa barua pepe, au kwenye kiungo kilicho kwenye SMS yetu, na ankara ya kodi ya KRA eTIMS kwa kila mauzo."],
      ["Kuchukua na kuletewa", "Chukua kwenye duka la Deed au kituo cha Deed Xpress ukiwa na pasi yako ya kuchukua, au uchague kuletewa. Ada ya kuletewa na muda wa kawaida wa eneo lako vinaonyeshwa kabla hujalipa. Tafadhali kagua bidhaa zako unapozipokea."],
      ["Kurudisha", "Laptop zilizopimwa upya na Deed zinaweza kurudishwa ndani ya siku {renewedDays} kwa sababu yoyote, kama ulivyozipokea na pamoja na vifaa vyake. Bidhaa mpya zilizofungwa zinaweza kurudishwa ndani ya siku {newDays} kama hazijafunguliwa. Bidhaa mpya isiyofanya kazi unapoipokea inabadilishwa kutoka stoo ukituambia ndani ya siku {newDays}. Bidhaa za washirika zinafuata masharti yaliyo kwenye ukurasa wa bidhaa. Haya yote ni nyongeza kwa haki zako za kisheria bidhaa ikiwa na hitilafu au isipolingana na maelezo."],
      ["Dhamana", "Laptop zilizopimwa upya zina dhamana ya Deed, miezi 6 isipokuwa ukurasa wa bidhaa useme vinginevyo, na unaweza kuiongeza kwa Deed Care+. Bidhaa mpya zina dhamana iliyoonyeshwa kwenye ukurasa wa bidhaa, ya mtengenezaji au ya Deed, na Deed inashughulikia dai kwa niaba yako kwa vyovyote. Dhamana inaanza siku unapopokea bidhaa."],
      ["Bidhaa za washirika na lipa baadaye", "Baadhi ya bidhaa zinaletwa na washirika na zinahifadhiwa kwanza, kisha zinalipwa mshirika akithibitisha. Ukichagua kulipa baadaye, mshirika wa fedha mwenye leseni anaamua na kukopesha chini ya masharti yake; Deed haikopeshi."],
      ["Kubadilisha kifaa", "Bei ya kubadilisha kifaa inayotolewa mtandaoni ni makadirio. Fundi anaithibitisha ukileta kifaa; ikitofautiana, unaweza kukataa na kurudi na kifaa chako."],
      ["Akaunti yako", "Unaingia kwa namba yako ya simu, barua pepe, passkey au akaunti ya Google. Usimpe mtu mwingine njia yako ya kuingia na utuambie mara moja ukidhani mtu mwingine ameitumia; unaweza kufunga akaunti yako kutoka kwenye ujumbe wowote wa usalama tunaokutumia. Tunaweza kusimamisha akaunti inayotumiwa kwa ulaghai au matumizi mabaya."],
      ["Makosa ya bei au maelezo", "Bidhaa ikiorodheshwa kwa bei iliyo wazi kuwa si sahihi au kwa maelezo yasiyo sahihi, tunakuambia kabla hujalipa. Tukigundua baada ya kulipa, unachagua: kulipa bei sahihi au kughairi na kurejeshewa pesa zote kwa njia uliyolipa."],
      ["Malipo ya kadi", "Malipo ya kadi yanapokelewa na Pesapal kwenye ukurasa wake salama. Deed haioni kamwe namba kamili ya kadi yako."],
      ["Lipa Pole Pole", "Lipa Pole Pole inakuwezesha kuweka akiba kwa M-Pesa kuelekea bidhaa, bila riba na bila ukaguzi wa mkopo. Akiba yako inashikiliwa na Deed kama amana inayorejesheka hadi bidhaa ilipwe kikamilifu. Masharti ya mpango wenyewe, ikiwemo kinachotokea bei ikibadilika au ukighairi, yanaonyeshwa kabla hujaanza na yanatumika kwa mpango huo."],
      ["Maoni", "Maoni lazima yawe uzoefu wako halisi wa bidhaa uliyonunua. Tunakagua kila maoni kabla hayajaonyeshwa na hatuchapishi yenye matusi, yasiyohusiana, yenye taarifa binafsi au matangazo. Hatubadilishi kamwe maoni ili kubadilisha maana yake."],
      ["Wajibu wetu", "Tunawajibika kwa tunachouza na kwa huduma yetu, kama sheria ya Kenya inavyoeleza. Hatuwajibiki kwa hasara ambazo hatungeweza kutarajia kwa busara, wala kwa data iliyobaki kwenye kifaa unachorudisha au kubadilisha, kwa hivyo ihifadhi na uifute kwanza. Hakuna chochote katika masharti haya kinachopunguza wajibu ambao sheria hairuhusu kupunguzwa."],
      ["Malalamiko na sheria", "Tuambie kwanza, kwa barua pepe, simu au WhatsApp, na tutajaribu kurekebisha. Masharti haya yanaongozwa na sheria za Kenya, na mahakama za Kenya ndizo zinazoamua mzozo wowote. Unaweza pia kuwasiliana na Mamlaka ya Ushindani ya Kenya kuhusu masuala ya watumiaji."],
      ["Taarifa zako", "Jinsi tunavyotumia taarifa zako imeelezwa kwenye sera yetu ya faragha."],
    ],
    links: "Maelezo zaidi yako kwenye kituo cha msaada:",
    returnsLink: "kurudisha",
    warrantyLink: "dhamana",
    deliveryLink: "kuchukua na kuletewa",
    privacyLink: "sera ya faragha",
    questions: "Maswali kuhusu masharti haya? Tuma barua pepe kwa",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/terms">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  await loadStoreProfile();
  return { title: T[lang].title, description: T[lang].intro(site.legal.name), ...pageMeta(lang, "/terms") };
}

/** Terms of sale: what sign-in and checkout ask the customer to accept. */
export default async function TermsPage({ params }: PageProps<"/[lang]/terms">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const from = await seller();
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/terms" }]} />
      <div className="prose">
        <h1 className="t-h1" style={{ margin: "8px 0 8px" }}>
          {t.title}
        </h1>
        <p className="t-small t-muted">{t.updated}</p>
        <p className="legal-review-note">{t.review}</p>
        <p>{t.intro(site.legal.name)}</p>
        <section>
          <h2 className="t-h3">{t.whoTitle}</h2>
          <p>
            {from.name}, {from.address}.{from.registration ? ` ${t.registration}: ${from.registration}.` : ""} <a href={`tel:+${site.phoneCall}`}>{from.phone}</a> · <a href={`mailto:${from.email}`}>{from.email}</a>
          </p>
        </section>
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
