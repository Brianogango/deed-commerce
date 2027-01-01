import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { seller } from "@/lib/seller";
import { site } from "@/lib/site";

/**
 * Deed's privacy policy under the Kenya Data Protection Act, 2019. Live while it awaits Deed's
 * lawyer (plan §19 item 5): the page says so. Keep it truthful about what the site collects;
 * change both languages together. The business's name, address and ODPC number come from
 * LEGAL_NAME, LEGAL_ADDRESS and ODPC_REGISTRATION (lib/site.ts).
 */

type Section = { id: string; h: string; p?: string[]; list?: string[] };

const UPDATED = { en: "1 January 2027", sw: "1 Januari 2027" };

const T = texts({
  en: {
    title: "Privacy policy",
    crumb: "Privacy",
    updated: (d: string) => `Last updated ${d}.`,
    review: "This policy is waiting for review by Deed's lawyer. It already describes truthfully what we collect and why; the wording may change.",
    who: (name: string, address: string) =>
      `${name} ("Deed", "we") runs this online store and decides how your personal data is used, so we are its data controller under the Kenya Data Protection Act, 2019. We are based in ${address}.`,
    odpc: (no: string) => (no ? `We are registered with the Office of the Data Protection Commissioner (ODPC), certificate ${no}.` : "Our registration with the Office of the Data Protection Commissioner (ODPC) is being completed."),
    contact: "Questions about this policy, or a request about your data:",
    sections: [
      {
        id: "collect",
        h: "What we collect",
        list: [
          "Your account: your phone number, your name, and an email address and KRA PIN only if you give them. If you sign in with Google we receive your name and email from Google. A passkey stores only a public key with us; your fingerprint or face never leaves your device.",
          "Orders and payments: what you bought, your delivery address or collection point, the M-Pesa number you pay from, and M-Pesa receipt numbers. Card payments are taken by Pesapal on its own page; we see only the card type, its last four digits and whether it was paid.",
          "After you buy: warranties, devices registered to you, repairs, returns and trade-ins, including the photos, serial numbers and condition answers you give us.",
          "What you choose to add: saved items, price and stock alerts, reviews (shown with your first name and initial), message preferences and your consent to offers, recorded with its date.",
          "Messages: what you write in a quote, support or callback request, with the name, phone, email and organisation you give, and what you type to the shopping assistant (see below).",
          "Email sign-up: your email address and the date you signed up, if you join our offers list.",
          "Lipa Pole Pole plans: the product, the amount, the schedule you choose and your payments.",
          "Deed Xpress agents: if you apply, your shop's details and photo, your national ID, KRA PIN certificate and business permit, your WhatsApp and M-Pesa numbers, and later the sales and commission on your account.",
          "Deed Business: your company's details and the names, emails and roles of the people it adds. Passwords are stored only as secure hashes.",
          "Security and technical data: the IP address, browser and device you sign in from, and when, so we can warn you about a new device, stop abuse such as repeated code requests, and investigate fraud.",
        ],
      },
      {
        id: "why",
        h: "Why we use it, and on what basis",
        list: [
          "To run your account and carry out your orders, deliveries, payments, warranties, repairs, returns, trade-ins and plans. The Act allows this because it is needed for our contract with you.",
          "To issue tax invoices through KRA eTIMS and keep business records for as long as tax law requires. This is a legal obligation.",
          "To keep accounts and payments safe, prevent fraud and improve our catalogue and service. These are our legitimate interests, and we weigh them against your rights.",
          "To send you offers by SMS, email or WhatsApp, only if you ticked the box or signed up for our emails. This is your consent, and you can withdraw it at any time in your account or with the link in any offer.",
        ],
      },
      {
        id: "share",
        h: "Who we share it with",
        p: ["Only the people needed to do what you asked, and never for their own marketing. We don't sell your personal data."],
        list: [
          "Safaricom, for M-Pesa payments, and Telerivet, our SMS provider, to send codes and order updates.",
          "Pesapal, for card payments.",
          "Google, only if you choose to sign in with Google.",
          "The Deed Xpress point you collect from, and the rider or courier delivering your order: your name, phone number and order.",
          "Partners who supply an item you ordered from them, with what they need to fulfil it.",
          "A licensed financing partner, only if you choose to pay later: your order number, the amount and your phone number. You apply on the partner's own page under its privacy notice; it tells us only whether it approved, the deposit and term, and when it has paid Deed. Deed doesn't see your credit assessment.",
          "Anthropic, our AI provider, for the shopping assistant (see below).",
          "KRA, and the police, courts or regulators when the law requires it.",
          "Our own systems: Deed's ERP keeps your orders, invoices, warranties and repairs, and our hosting provider, Contabo, stores the data for us.",
          "Our emails go out from Deed's own company mailboxes, on our email hosting company's server.",
        ],
      },
      {
        id: "assistant",
        h: "Shopping assistant",
        p: [
          "What you type to the shopping assistant (Ask Deed) is sent to Anthropic, our AI provider, with product information from our catalogue, so it can write the answer. It is not linked to your account, we don't keep the conversation on our servers, and Anthropic doesn't use it to train its models. The conversation stays in your browser until you close the tab. If you ask for a person, the conversation goes to Deed's support team with your request.",
          "Please don't type personal details such as ID or M-Pesa numbers into the assistant.",
        ],
      },
      {
        id: "abroad",
        h: "Data sent outside Kenya",
        p: [
          "This site, its records and Deed's own system run on servers we rent from Contabo, in a data centre outside Kenya. Other providers outside Kenya are Telerivet, which passes on our SMS messages; Anthropic in the United States, for the shopping assistant; Google, if you sign in with Google; and WhatsApp, if you message us there. We use only providers that protect personal data to the standard the Act requires, and send them only what the task needs.",
        ],
      },
      {
        id: "keep",
        h: "How long we keep it",
        list: [
          "Sign-in codes expire after 10 minutes and are stored only in a form that can't be read back.",
          "Your account is kept while you use it. When you delete it, your sign-in details, addresses, saved items, carts and passkeys are erased at once.",
          "Orders and tax invoices are kept for at least five years, as Kenyan tax law requires. After you delete your account they are kept without your name.",
          "Warranty, repair and return records are kept for as long as the warranty or claim lasts, then as business records for as long as the law requires.",
          "Agent applications and documents are kept while the application or agency is active, and afterwards only as long as the law requires.",
          "Your address stays on our offers list until you unsubscribe, with the link in any email.",
          "Quote and support requests are kept while we deal with them, and afterwards only as long as we need the record.",
          "Shopping assistant conversations are not kept on our servers.",
        ],
      },
      {
        id: "safe",
        h: "How we protect it",
        p: [
          "The site uses HTTPS everywhere. Sign-in codes and passwords are stored only as secure hashes, sign-in attempts are limited, and staff see only what their job needs. We tell you when someone signs in on a new device or changes your phone number or email, and you can lock your account from that message. If a breach puts your data at risk, we will tell the Data Commissioner, and you where the Act requires, without delay.",
        ],
      },
      {
        id: "rights",
        h: "Your rights",
        p: ["Under the Kenya Data Protection Act, 2019 you have the right to:"],
        list: [
          "be told how your data is used (this policy);",
          "see the personal data we hold about you: Account › Profile › Download my data gives you a copy;",
          "have wrong or incomplete data corrected;",
          "have your data deleted: Account › Profile › Delete account, except records the law makes us keep;",
          "object to our use of your data, including for offers, and withdraw consent at any time;",
          "receive your data in a format you can take elsewhere;",
          "not be subject to a decision based only on automated processing that significantly affects you. Deed doesn't make such decisions; a pay-later partner makes its own credit decision under its own notice.",
        ],
      },
      {
        id: "complain",
        h: "Complaints",
        p: [
          "Please tell us first and we will try to put it right. You can also complain to the Office of the Data Protection Commissioner at www.odpc.go.ke.",
        ],
      },
      {
        id: "children",
        h: "Children",
        p: ["The store is for adults. We don't knowingly open accounts for anyone under 18; a parent or guardian should buy for them."],
      },
      {
        id: "cookies",
        h: "Cookies and your browser",
        p: [
          "We use only the cookies the site needs to work: to keep you signed in (30 days), to hold your cart (60 days), to let you open an order you placed without an account (30 days), to apply a promo code (7 days), to remember your language (a year), to recognise a device you've signed in from before (5 years), and short-lived ones during Google sign-in and business-account set-up. We don't use advertising or tracking cookies, or any analytics service, so there is nothing to accept or refuse.",
          "Your compare list, recent searches, recently viewed items and items saved before you sign in are kept in your browser, and you can clear them there. To show them to you, the page asks us for those products' names and prices; we don't keep a record of it against you.",
        ],
      },
      {
        id: "changes",
        h: "Changes to this policy",
        p: ["When we change this policy we update the date at the top. If a change affects how we use data you've already given us, we will tell you before it applies."],
      },
    ] as Section[],
  },
  sw: {
    title: "Sera ya faragha",
    crumb: "Faragha",
    updated: (d: string) => `Ilisasishwa ${d}.`,
    review: "Sera hii inasubiri kukaguliwa na wakili wa Deed. Tayari inaeleza kwa ukweli tunachokusanya na kwa nini; maneno yanaweza kubadilika.",
    who: (name: string, address: string) =>
      `${name} ("Deed", "sisi") inaendesha duka hili la mtandaoni na kuamua jinsi data yako binafsi inavyotumika, kwa hivyo sisi ni mdhibiti wa data hiyo chini ya Sheria ya Ulinzi wa Data ya Kenya, 2019. Tuko ${address}.`,
    odpc: (no: string) => (no ? `Tumesajiliwa na Ofisi ya Kamishna wa Ulinzi wa Data (ODPC), cheti namba ${no}.` : "Usajili wetu na Ofisi ya Kamishna wa Ulinzi wa Data (ODPC) unakamilishwa."),
    contact: "Maswali kuhusu sera hii, au ombi kuhusu data yako:",
    sections: [
      {
        id: "collect",
        h: "Tunachokusanya",
        list: [
          "Akaunti yako: namba yako ya simu, jina lako, na barua pepe na KRA PIN ikiwa tu utazitoa. Ukiingia kwa Google tunapokea jina na barua pepe yako kutoka Google. Ufunguo wa siri (passkey) unahifadhi kwetu ufunguo wa umma tu; alama ya kidole au uso wako haitoki kamwe kwenye kifaa chako.",
          "Oda na malipo: ulichonunua, anwani yako ya kuletewa au kituo cha kuchukulia, namba ya M-Pesa unayolipia, na namba za risiti za M-Pesa. Malipo ya kadi yanapokelewa na Pesapal kwenye ukurasa wake; sisi tunaona aina ya kadi, tarakimu zake nne za mwisho na kama imelipwa tu.",
          "Baada ya kununua: dhamana, vifaa vilivyosajiliwa kwako, matengenezo, urudishaji na kubadilisha vifaa, pamoja na picha, namba za serial na majibu kuhusu hali ya kifaa unayotupa.",
          "Unachochagua kuongeza: vitu ulivyohifadhi, arifa za bei na za bidhaa kurudi, maoni (yanaonyeshwa kwa jina lako la kwanza na herufi ya kwanza ya jina la pili), mapendeleo ya ujumbe na idhini yako ya kupokea ofa, inayohifadhiwa pamoja na tarehe yake.",
          "Ujumbe: unachoandika kwenye ombi la bei, la msaada au la kupigiwa simu, pamoja na jina, simu, barua pepe na shirika unalotupa, na unachoandika kwa msaidizi wa ununuzi (tazama hapa chini).",
          "Kujiandikisha kwa barua pepe: anwani yako ya barua pepe na tarehe uliyojiandikisha, ukijiunga na orodha yetu ya ofa.",
          "Mipango ya Lipa Pole Pole: bidhaa, kiasi, ratiba unayochagua na malipo yako.",
          "Mawakala wa Deed Xpress: ukiomba, taarifa na picha ya duka lako, kitambulisho chako cha taifa, cheti cha KRA PIN na kibali cha biashara, namba zako za WhatsApp na M-Pesa, na baadaye mauzo na kamisheni kwenye akaunti yako.",
          "Deed Business: taarifa za kampuni yako na majina, barua pepe na majukumu ya watu inaowaongeza. Nywila zinahifadhiwa kwa njia salama isiyoweza kusomwa tu.",
          "Usalama na taarifa za kiufundi: anwani ya IP, kivinjari na kifaa unachoingia nacho, na lini, ili tukuonye kuhusu kifaa kipya, tuzuie matumizi mabaya kama kuomba namba za siri mara nyingi, na tuchunguze ulaghai.",
        ],
      },
      {
        id: "why",
        h: "Kwa nini tunaitumia, na kwa msingi gani",
        list: [
          "Kuendesha akaunti yako na kutekeleza oda, uletaji, malipo, dhamana, matengenezo, urudishaji, kubadilisha vifaa na mipango yako. Sheria inaruhusu hili kwa sababu linahitajika kwa mkataba wetu nawe.",
          "Kutoa ankara za kodi kupitia KRA eTIMS na kuhifadhi kumbukumbu za biashara kwa muda sheria ya kodi inavyotaka. Hili ni wajibu wa kisheria.",
          "Kulinda akaunti na malipo, kuzuia ulaghai na kuboresha katalogi na huduma yetu. Haya ni maslahi yetu halali, na tunayapima dhidi ya haki zako.",
          "Kukutumia ofa kwa SMS, barua pepe au WhatsApp, ikiwa tu uliweka alama au ulijiandikisha kupokea barua pepe zetu. Hii ni idhini yako, na unaweza kuiondoa wakati wowote kwenye akaunti yako au kwa kiungo kilicho kwenye kila ofa.",
        ],
      },
      {
        id: "share",
        h: "Tunaowashirikisha",
        p: ["Wale tu wanaohitajika kufanya ulichoomba, na kamwe si kwa matangazo yao wenyewe. Hatuuzi data yako binafsi."],
        list: [
          "Safaricom, kwa malipo ya M-Pesa, na Telerivet, mtoa huduma wetu wa SMS, kutuma namba za siri na taarifa za oda.",
          "Pesapal, kwa malipo ya kadi.",
          "Google, ikiwa tu utachagua kuingia kwa Google.",
          "Kituo cha Deed Xpress unachochukulia, na mwendesha pikipiki au kampuni inayokuletea oda: jina lako, namba ya simu na oda yako.",
          "Washirika wanaoleta bidhaa uliyoagiza kutoka kwao, pamoja na wanachohitaji kuitimiza.",
          "Mshirika wa fedha mwenye leseni, ikiwa tu utachagua kulipa baadaye: namba ya oda, kiasi na namba yako ya simu. Unaomba kwenye ukurasa wa mshirika chini ya taarifa yake ya faragha; anatuambia tu kama ameidhinisha, amana na muda, na alipoilipa Deed. Deed haioni tathmini yako ya mkopo.",
          "Anthropic, mtoa huduma wetu wa AI, kwa msaidizi wa ununuzi (tazama hapa chini).",
          "KRA, na polisi, mahakama au wadhibiti sheria inapotaka.",
          "Mifumo yetu wenyewe: ERP ya Deed inahifadhi oda, ankara, dhamana na matengenezo yako, na mtoa huduma wetu wa seva, Contabo, anahifadhi data hiyo kwa niaba yetu.",
          "Barua pepe zetu zinatumwa kutoka kwenye masanduku ya barua pepe ya Deed yenyewe, kwenye seva ya kampuni inayotuhifadhia barua pepe.",
        ],
      },
      {
        id: "assistant",
        h: "Msaidizi wa ununuzi",
        p: [
          "Unachoandika kwa msaidizi wa ununuzi (Uliza Deed) kinatumwa kwa Anthropic, mtoa huduma wetu wa AI, pamoja na taarifa za bidhaa kutoka kwenye katalogi yetu, ili aandike jibu. Hakihusishwi na akaunti yako, hatuhifadhi mazungumzo kwenye seva zetu, na Anthropic hayatumii kufunza mifumo yake. Mazungumzo yanabaki kwenye kivinjari chako hadi ufunge ukurasa. Ukiomba kuongea na mtu, mazungumzo yanatumwa kwa timu ya msaada ya Deed pamoja na ombi lako.",
          "Tafadhali usiandike taarifa binafsi kama namba ya kitambulisho au ya M-Pesa kwa msaidizi.",
        ],
      },
      {
        id: "abroad",
        h: "Data inayotumwa nje ya Kenya",
        p: [
          "Tovuti hii, kumbukumbu zake na mfumo wa Deed zinaendeshwa kwenye seva tunazokodi kutoka Contabo, katika kituo cha data kilicho nje ya Kenya. Watoa huduma wengine walio nje ya Kenya ni Telerivet, inayopitisha SMS zetu; Anthropic nchini Marekani, kwa msaidizi wa ununuzi; Google, ukiingia kwa Google; na WhatsApp, ukituandikia huko. Tunatumia tu watoa huduma wanaolinda data binafsi kwa kiwango Sheria inachotaka, na tunawatumia tu kile kazi inachohitaji.",
        ],
      },
      {
        id: "keep",
        h: "Tunaihifadhi kwa muda gani",
        list: [
          "Namba za siri za kuingia zinaisha baada ya dakika 10 na zinahifadhiwa kwa njia isiyoweza kusomwa tena.",
          "Akaunti yako inahifadhiwa unapoitumia. Ukiifuta, taarifa zako za kuingia, anwani, vitu ulivyohifadhi, vikapu na passkeys vinafutwa mara moja.",
          "Oda na ankara za kodi zinahifadhiwa kwa angalau miaka mitano, kama sheria ya kodi ya Kenya inavyotaka. Baada ya kufuta akaunti yako zinahifadhiwa bila jina lako.",
          "Kumbukumbu za dhamana, matengenezo na urudishaji zinahifadhiwa muda wote dhamana au dai linapoendelea, kisha kama kumbukumbu za biashara kwa muda sheria inavyotaka.",
          "Maombi na nyaraka za mawakala zinahifadhiwa ombi au uwakala unapoendelea, na baadaye kwa muda sheria inavyotaka tu.",
          "Anwani yako inabaki kwenye orodha yetu ya ofa hadi ujiondoe, kwa kiungo kilicho kwenye kila barua pepe.",
          "Maombi ya bei na ya msaada yanahifadhiwa tunapoyashughulikia, na baadaye kwa muda tunaohitaji kumbukumbu hiyo tu.",
          "Mazungumzo na msaidizi wa ununuzi hayahifadhiwi kwenye seva zetu.",
        ],
      },
      {
        id: "safe",
        h: "Tunavyoilinda",
        p: [
          "Tovuti inatumia HTTPS kila mahali. Namba za siri na nywila zinahifadhiwa kwa njia salama isiyoweza kusomwa tu, majaribio ya kuingia yanawekewa kikomo, na wafanyakazi wanaona tu kile kazi yao inachohitaji. Tunakujulisha mtu anapoingia kwenye kifaa kipya au kubadilisha namba yako ya simu au barua pepe, na unaweza kufunga akaunti yako kutoka kwenye ujumbe huo. Uvunjaji wa usalama ukiweka data yako hatarini, tutamjulisha Kamishna wa Data, na wewe pale Sheria inapotaka, bila kuchelewa.",
        ],
      },
      {
        id: "rights",
        h: "Haki zako",
        p: ["Chini ya Sheria ya Ulinzi wa Data ya Kenya, 2019 una haki ya:"],
        list: [
          "kuelezwa jinsi data yako inavyotumika (sera hii);",
          "kuona data binafsi tunayohifadhi kukuhusu: Akaunti › Wasifu › Pakua taarifa zangu inakupa nakala;",
          "kusahihishiwa data isiyo sahihi au isiyokamilika;",
          "kufutiwa data yako: Akaunti › Wasifu › Futa akaunti, isipokuwa kumbukumbu ambazo sheria inatulazimu kuhifadhi;",
          "kupinga matumizi ya data yako, ikiwemo kwa ofa, na kuondoa idhini wakati wowote;",
          "kupokea data yako katika muundo unaoweza kuipeleka kwingine;",
          "kutoamuliwa jambo kwa usindikaji wa kiotomatiki pekee unaokuathiri kwa kiasi kikubwa. Deed haifanyi maamuzi kama hayo; mshirika wa kulipa baadaye hufanya uamuzi wake wa mkopo chini ya taarifa yake.",
        ],
      },
      {
        id: "complain",
        h: "Malalamiko",
        p: ["Tafadhali tuambie kwanza na tutajaribu kurekebisha. Unaweza pia kulalamika kwa Ofisi ya Kamishna wa Ulinzi wa Data kupitia www.odpc.go.ke."],
      },
      {
        id: "children",
        h: "Watoto",
        p: ["Duka hili ni la watu wazima. Hatufungui akaunti kwa makusudi kwa mtu yeyote aliye chini ya miaka 18; mzazi au mlezi anunue kwa niaba yao."],
      },
      {
        id: "cookies",
        h: "Vidakuzi na kivinjari chako",
        p: [
          "Tunatumia tu vidakuzi ambavyo tovuti inahitaji ili ifanye kazi: kukuweka umeingia (siku 30), kuhifadhi kikapu chako (siku 60), kukuwezesha kufungua oda uliyoweka bila akaunti (siku 30), kutumia msimbo wa punguzo (siku 7), kukumbuka lugha yako (mwaka mmoja), kutambua kifaa ulichowahi kuingia nacho (miaka 5), na vya muda mfupi wakati wa kuingia kwa Google na kuanzisha akaunti ya biashara. Hatutumii vidakuzi vya matangazo, vya kufuatilia, wala huduma yoyote ya takwimu, kwa hivyo hakuna cha kukubali au kukataa.",
          "Orodha yako ya kulinganisha, utafutaji wa karibuni, bidhaa ulizotazama na ulizohifadhi kabla ya kuingia zinabaki kwenye kivinjari chako, na unaweza kuzifuta hapo. Ili kukuonyesha, ukurasa unatuuliza majina na bei za bidhaa hizo; hatuhifadhi kumbukumbu yake dhidi yako.",
        ],
      },
      {
        id: "changes",
        h: "Mabadiliko ya sera hii",
        p: ["Tunapobadilisha sera hii tunasasisha tarehe iliyo juu. Mabadiliko yakiathiri jinsi tunavyotumia data uliyokwisha kutupa, tutakujulisha kabla hayajaanza kutumika."],
      },
    ] as Section[],
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, ...pageMeta(lang, "/privacy") };
}

export default async function PrivacyPage({ params }: PageProps<"/[lang]/privacy">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const from = await seller();
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/privacy" }]} />
      <div className="prose">
        <h1 className="t-h1" style={{ margin: "8px 0 8px" }}>
          {t.title}
        </h1>
        <p className="t-small t-muted">{t.updated(UPDATED[lang])}</p>
        <p className="legal-review-note">{t.review}</p>
        <p>
          {t.who(from.name, from.address)} {t.odpc(site.legal.odpcRegistration)}
        </p>
        <p>
          {t.contact} <a href={`mailto:${site.email}`}>{site.email}</a> · <a href={`tel:+${site.phoneCall}`}>{site.phoneDisplay}</a>
        </p>
        {t.sections.map((s) => (
          <section key={s.id} id={s.id}>
            <h2 className="t-h3">{s.h}</h2>
            {s.p?.map((x) => <p key={x}>{x}</p>)}
            {s.list && (
              <ul>
                {s.list.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
