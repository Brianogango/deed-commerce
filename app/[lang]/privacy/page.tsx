import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { site } from "@/lib/site";

// TODO(phase 0): replace with the full privacy policy once Deed is registered with the ODPC
// and the policy has been reviewed (plan §18.1, §19 item 5). Keep this page truthful about
// what the site collects at each phase; the Kiswahili needs the same legal review.
const T = texts({
  en: {
    title: "Privacy notice",
    crumb: "Privacy",
    sections: [
      ["Your account", "You sign in with your phone number and a code we send by SMS. We keep your number, your name, and an email address and KRA PIN only if you give them. Your orders, payments, warranties, returns and devices are kept with your account."],
      ["Orders and payments", "To fulfil an order we use your delivery address or chosen collection point, and the M-Pesa number you pay from. Card payments are taken by our payment provider on its own page; we see only the card type and last digits. Tax invoices are issued through KRA eTIMS."],
      ["Who we share with", "Only who is needed to carry out what you asked: Safaricom for M-Pesa and SMS, our payment provider for cards, the Deed Xpress point you collect from, and, for partner items, the partner that supplies them. We don't sell your details."],
      ["What you choose to give us", "Saved items and price alerts, message preferences, photos you add for a trade-in or a return, and reviews. Reviews show your first name and initial. Offers are sent only if you tick them, and that consent is recorded with its date; untick it at any time."],
      ["Quote and support requests", "When you send a quote or support request, what you write goes to the Deed team that handles it, so we can answer you, and is not used for anything else. Repairs are booked and tracked on Deed's repair pages, which open already signed in from your account."],
      ["Shopping assistant", "What you type to the shopping assistant (Ask Deed) is sent to our AI provider, Anthropic, to write the answer, together with product information from our catalogue. It is not linked to your account, we don't keep the conversation on our servers, and our provider doesn't use it to train its models. The conversation stays in your browser until you close the tab. If you ask for a person, the conversation is sent to Deed's support team with your request. Please don't type personal details such as ID or M-Pesa numbers."],
      ["Pay later", "If you choose to pay later, your order number, the amount and your phone number go through Deed's ERP to the licensed financing partner you chose, and you apply on the partner's own page under its privacy notice and terms. The partner tells us only whether it approved, the deposit and term it set, and when it has paid Deed. Deed doesn't see your credit assessment."],
      ["Becoming an agent", "If you apply to be a Deed Xpress agent, your shop details, a photo of the shop, your ID, KRA PIN certificate and business permit go to Deed's Xpress team to check your application. Commission is paid only to the M-Pesa number you confirmed."],
      ["Cookies and your browser", "We use a cookie to keep you signed in and one to remember your language. Your compare list and recently viewed items stay in your browser and are not sent to us."],
    ],
    assistant: "Shopping assistant",
    rights: "To see, correct or delete what we hold about you, email",
    full: "Deed's full privacy policy under the Kenya Data Protection Act, 2019 will be published here.",
  },
  sw: {
    title: "Taarifa ya faragha",
    crumb: "Faragha",
    sections: [
      ["Akaunti yako", "Unaingia kwa namba yako ya simu na namba ya siri tunayokutumia kwa SMS. Tunahifadhi namba yako, jina lako, na barua pepe na KRA PIN ikiwa tu utazitoa. Oda, malipo, dhamana, urudishaji na vifaa vyako vinahifadhiwa pamoja na akaunti yako."],
      ["Oda na malipo", "Kutimiza oda tunatumia anwani yako ya kuletewa au kituo ulichochagua, na namba ya M-Pesa unayolipia. Malipo ya kadi yanapokelewa na mtoa huduma wetu wa malipo kwenye ukurasa wake; sisi tunaona aina ya kadi na tarakimu za mwisho tu. Ankara za kodi zinatolewa kupitia KRA eTIMS."],
      ["Tunaowashirikisha", "Wale tu wanaohitajika kutekeleza ulichoomba: Safaricom kwa M-Pesa na SMS, mtoa huduma wetu wa malipo kwa kadi, kituo cha Deed Xpress unachochukulia, na, kwa bidhaa za washirika, mshirika anayezileta. Hatuuzi taarifa zako."],
      ["Unachochagua kutupa", "Vitu ulivyohifadhi na arifa za bei, mapendeleo ya ujumbe, picha unazoongeza kwa kubadilisha kifaa au kurudisha, na maoni. Maoni yanaonyesha jina lako la kwanza na herufi ya kwanza ya jina la pili. Ofa zinatumwa tu ukiziwekea alama, na idhini hiyo inahifadhiwa pamoja na tarehe yake; iondoe wakati wowote."],
      ["Maombi ya bei na msaada", "Ukituma ombi la bei au la msaada, unachoandika kinaenda kwa timu ya Deed inayolishughulikia, ili tukujibu, na hakitumiki kwa jambo lingine. Matengenezo yanawekwa na kufuatiliwa kwenye kurasa za matengenezo za Deed, zinazofunguka ukiwa umeshaingia kutoka akaunti yako."],
      ["Msaidizi wa ununuzi", "Unachoandika kwa msaidizi wa ununuzi (Uliza Deed) kinatumwa kwa mtoa huduma wetu wa AI, Anthropic, ili kuandika jibu, pamoja na taarifa za bidhaa kutoka kwenye katalogi yetu. Hakihusishwi na akaunti yako, hatuhifadhi mazungumzo kwenye seva zetu, na mtoa huduma wetu hayatumii kufunza mifumo yake. Mazungumzo yanabaki kwenye kivinjari chako hadi ufunge ukurasa. Ukiomba kuongea na mtu, mazungumzo yanatumwa kwa timu ya msaada ya Deed pamoja na ombi lako. Tafadhali usiandike taarifa binafsi kama namba ya kitambulisho au ya M-Pesa."],
      ["Lipa baadaye", "Ukichagua kulipa baadaye, namba ya oda yako, kiasi na namba yako ya simu vinapita kwenye ERP ya Deed kwenda kwa mshirika wa fedha mwenye leseni uliyemchagua, na unaomba kwenye ukurasa wa mshirika chini ya taarifa yake ya faragha na masharti yake. Mshirika anatuambia tu kama ameidhinisha, amana na muda alioweka, na alipoilipa Deed. Deed haioni tathmini yako ya mkopo."],
      ["Kuwa wakala", "Ukiomba kuwa wakala wa Deed Xpress, taarifa za duka lako, picha ya duka, kitambulisho, cheti cha KRA PIN na kibali cha biashara vinaenda kwa timu ya Xpress ya Deed kukagua maombi yako. Kamisheni inalipwa tu kwa namba ya M-Pesa uliyoithibitisha."],
      ["Vidakuzi na kivinjari chako", "Tunatumia kidakuzi kimoja kukuweka umeingia na kingine kukumbuka lugha yako. Orodha yako ya kulinganisha na bidhaa ulizotazama karibuni zinabaki kwenye kivinjari chako na hazitumwi kwetu."],
    ],
    assistant: "Msaidizi wa ununuzi",
    rights: "Kuona, kusahihisha au kufuta tunachohifadhi kukuhusu, tuma barua pepe kwa",
    full: "Sera kamili ya faragha ya Deed chini ya Sheria ya Ulinzi wa Data ya Kenya, 2019 itachapishwa hapa.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, ...pageMeta(lang, "/privacy") };
}

export default async function PrivacyPage({ params }: PageProps<"/[lang]/privacy">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/privacy" }]} />
      <div className="prose">
        <h1 className="t-h1" style={{ margin: "8px 0 24px" }}>
          {t.title}
        </h1>
        {t.sections.map(([heading, text]) => (
          <section key={heading} id={heading === t.assistant ? "assistant" : undefined}>
            <h2 className="t-h3">{heading}</h2>
            <p>{text}</p>
          </section>
        ))}
        <p>
          {t.rights} <a href={`mailto:${site.email}`}>{site.email}</a>. {t.full}
        </p>
      </div>
    </div>
  );
}
