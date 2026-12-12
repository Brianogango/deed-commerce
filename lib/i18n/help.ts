import type { Lang } from "./config";

/**
 * Help centre text (A1.19) in both languages. Return terms are the decided
 * launch policy (§8); a lawyer checks them before launch, and the Kiswahili
 * needs a native speaker's review along with them.
 */
export const HELP = {
  en: {
    title: "Help centre",
    description: "Warranty, returns and refunds, collection and delivery, and paying at Deed Technologies.",
    crumb: "Help",
    heading: "How can we help?",
    warranty: "Warranty",
    warrantyIntro: "Deed is the one place to go for every warranty claim, whoever made the product.",
    warrantyCols: ["Item", "Warranty", "How a claim works"],
    warrantyRows: [
      ["Deed-tested renewed", "6 months from Deed", "Our workshop repairs or replaces it at no charge."],
      ["New, stocked by Deed", "The manufacturer's, shown on the product page", "Bring it to the shop. We log the claim, send it to the manufacturer's service centre and keep you updated by SMS. Dead on arrival within 7 days: swapped from stock at once."],
      ["From a partner", "The partner's terms, shown on the product page", "Through Deed to the partner, with the same updates."],
    ],
    warrantyNote: "Warranties are tied to the serial number and your receipt, not to a phone number.",
    returns: "Returns and refunds",
    returnsCols: ["Item", "Return window", "Outcome"],
    returnsRows: [
      ["New, sealed (unopened)", "7 days, any reason", "Full refund"],
      ["New, opened", "Faulty or not as described", "Dead on arrival within 7 days: swap from stock. Later faults: warranty."],
      ["Deed-tested renewed", "30 days, any reason, returned as received with accessories", "Full refund, or swap for another unit"],
      ["From a partner", "The partner's terms shown on the page; at least faulty or not as described", "Refund or replacement through Deed"],
      ["Software licences", "Unused and unactivated only", "Refund"],
      ["IT services", "Covered by the service agreement", "Re-do or credit"],
    ],
    refundsNote: "M-Pesa payments are refunded to the number you paid from, within one business day of approval. Card payments are refunded to the card through our payment provider.",
    collection: "Delivery and collection",
    collectionIntro: "Collect from one of our points, or ask for delivery within Nairobi when you order.",
    openMaps: "Open in Maps",
    memory: "Choosing memory and storage",
    memoryCols: ["If you mostly…", "Memory", "Storage"],
    memoryRows: [
      ["Write documents, browse and email", "8 GB", "256 GB"],
      ["Keep many tabs open, use spreadsheets and video calls", "16 GB", "512 GB"],
      ["Edit photos or video, or run design software", "32 GB", "1 TB"],
    ],
    memoryNote: "Not sure? Tell us what you use your laptop for on WhatsApp and we'll suggest a build. Upgrades are fitted and tested in our workshop before collection.",
    paying: "Paying",
    payingText:
      "All prices are in Kenyan shillings and exclude VAT. If you need VAT on your invoice, tick “Add VAT” at checkout and 16% is added. Pay online by M-Pesa or card, save with Lipa Pole Pole, or order on WhatsApp or at the shop. Every purchase gets a tax invoice through KRA eTIMS; give us your KRA PIN and company name for a business invoice.",
    contact: "Contact us",
    contactCall: "Call or WhatsApp",
    contactEmail: "or email",
    contactQuote: "For an office quote, use the",
    contactForm: "IT services form",
  },
  sw: {
    title: "Kituo cha msaada",
    description: "Dhamana, kurudisha na kurejeshewa pesa, kuchukua na usafirishaji, na malipo kwa Deed Technologies.",
    crumb: "Msaada",
    heading: "Tukusaidie vipi?",
    warranty: "Dhamana",
    warrantyIntro: "Deed ndiyo sehemu moja ya kupeleka kila dai la dhamana, bila kujali nani alitengeneza bidhaa.",
    warrantyCols: ["Bidhaa", "Dhamana", "Jinsi dai linavyoshughulikiwa"],
    warrantyRows: [
      ["Zilizopimwa upya na Deed", "Miezi 6 kutoka Deed", "Karakana yetu inaitengeneza au kuibadilisha bila malipo."],
      ["Mpya, zilizopo kwa Deed", "Ya mtengenezaji, inaonyeshwa kwenye ukurasa wa bidhaa", "Ilete dukani. Tunaandika dai, tunalipeleka kituo cha huduma cha mtengenezaji na kukujulisha kwa SMS. Ikifika haifanyi kazi ndani ya siku 7: tunakubadilishia papo hapo kutoka stoo."],
      ["Kutoka kwa mshirika", "Masharti ya mshirika, yanaonyeshwa kwenye ukurasa wa bidhaa", "Kupitia Deed kwenda kwa mshirika, pamoja na taarifa zile zile."],
    ],
    warrantyNote: "Dhamana inafuata namba ya siri ya kifaa na risiti yako, si namba ya simu.",
    returns: "Kurudisha na kurejeshewa pesa",
    returnsCols: ["Bidhaa", "Muda wa kurudisha", "Matokeo"],
    returnsRows: [
      ["Mpya, imefungwa (haijafunguliwa)", "Siku 7, kwa sababu yoyote", "Kurejeshewa pesa zote"],
      ["Mpya, imefunguliwa", "Ikiwa na hitilafu au si kama ilivyoelezwa", "Ikifika haifanyi kazi ndani ya siku 7: tunabadilisha kutoka stoo. Hitilafu za baadaye: dhamana."],
      ["Zilizopimwa upya na Deed", "Siku 30, kwa sababu yoyote, ikirudishwa kama ulivyoipokea pamoja na vifaa vyake", "Kurejeshewa pesa zote, au kubadilisha na kifaa kingine"],
      ["Kutoka kwa mshirika", "Masharti ya mshirika yaliyoonyeshwa kwenye ukurasa; angalau ikiwa na hitilafu au si kama ilivyoelezwa", "Kurejeshewa pesa au kubadilishiwa kupitia Deed"],
      ["Leseni za programu", "Zisizotumika na zisizoamilishwa tu", "Kurejeshewa pesa"],
      ["Huduma za IT", "Kulingana na mkataba wa huduma", "Kufanya upya au salio"],
    ],
    refundsNote: "Malipo ya M-Pesa hurejeshwa kwa namba uliyolipia, ndani ya siku moja ya kazi baada ya kuidhinishwa. Malipo ya kadi hurejeshwa kwenye kadi kupitia mtoa huduma wetu wa malipo.",
    collection: "Usafirishaji na kuchukua",
    collectionIntro: "Chukua kwenye moja ya vituo vyetu, au omba kuletewa ndani ya Nairobi unapoagiza.",
    openMaps: "Fungua kwenye Ramani",
    memory: "Kuchagua memory na hifadhi",
    memoryCols: ["Ikiwa mara nyingi…", "Memory", "Hifadhi"],
    memoryRows: [
      ["Unaandika nyaraka, unavinjari na barua pepe", "8 GB", "256 GB"],
      ["Unafungua tabo nyingi, unatumia spreadsheet na simu za video", "16 GB", "512 GB"],
      ["Unahariri picha au video, au unatumia programu za usanifu", "32 GB", "1 TB"],
    ],
    memoryNote: "Huna uhakika? Tuambie kwa WhatsApp unatumia laptop kwa kazi gani tukupendekezee. Nyongeza zinawekwa na kupimwa kwenye karakana yetu kabla ya kuchukua.",
    paying: "Malipo",
    payingText:
      "Bei zote ni kwa shilingi za Kenya bila VAT. Ukihitaji VAT kwenye ankara, chagua “Ongeza VAT” wakati wa kulipa na 16% inaongezwa. Lipa mtandaoni kwa M-Pesa au kadi, weka akiba kwa Lipa Pole Pole, au agiza kwa WhatsApp au dukani. Kila ununuzi unapata ankara ya kodi kupitia KRA eTIMS; tupe KRA PIN na jina la kampuni kwa ankara ya biashara.",
    contact: "Wasiliana nasi",
    contactCall: "Piga simu au WhatsApp",
    contactEmail: "au barua pepe",
    contactQuote: "Kwa bei ya ofisi, tumia",
    contactForm: "fomu ya huduma za IT",
  },
} as const satisfies Record<Lang, unknown>;
