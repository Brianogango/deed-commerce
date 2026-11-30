import "server-only";

import { cookies, headers } from "next/headers";

import { asLang, type Lang, LANG_COOKIE } from "./config";

/**
 * Messages that server actions send back (checkout errors, sign-in, cart).
 * The business code keeps one English source of truth; the shopper sees it
 * in their language. Unknown messages fall back to English.
 * TODO(content): native-speaker review along with sw.ts.
 */
const SW: Record<string, string> = {
  // checkout validation (lib/orders)
  "Enter the company name for the invoice.": "Weka jina la kampuni kwa ajili ya ankara.",
  "Choose a county.": "Chagua kaunti.",
  "That email address doesn't look right.": "Barua pepe hiyo haionekani sawa.",
  "A KRA PIN looks like P051234567X.": "KRA PIN huonekana hivi: P051234567X.",
  "Choose where you'll collect.": "Chagua utakapochukulia.",
  "Enter the M-Pesa number that will pay, like 0712 345 678.": "Weka namba ya M-Pesa itakayolipa, kama 0712 345 678.",
  "Enter a Kenyan mobile number for the rider.": "Weka namba ya simu ya Kenya kwa ajili ya mpelekaji.",
  "Who should the rider ask for?": "Mpelekaji amuulizie nani?",
  "Enter the street or building.": "Weka barabara au jengo.",
  "Enter the town or estate.": "Weka mji au mtaa.",
  "Something in your cart is no longer available. Remove it to continue.": "Kuna bidhaa kwenye kikapu chako ambayo haipatikani tena. Iondoe ili kuendelea.",
  "We can't reach our order system right now, so we can't take payment safely. Your cart is saved and nothing has been charged.":
    "Hatuwezi kufikia mfumo wetu wa oda kwa sasa, kwa hiyo hatuwezi kupokea malipo kwa usalama. Kikapu chako kimehifadhiwa na hujatozwa chochote.",
  "You already have 3 payments waiting. Finish or let one expire first.": "Tayari una malipo 3 yanayosubiri. Maliza moja au acha moja liishe muda kwanza.",
  "Your cart is empty.": "Kikapu chako kiko tupu.",
  "That item has just sold or is no longer available.": "Bidhaa hiyo imeuzwa sasa hivi au haipatikani tena.",
  "Something in your cart has just sold or is no longer available.": "Kuna bidhaa kwenye kikapu chako ambayo imeuzwa sasa hivi au haipatikani tena.",
  // payments
  "Sign in again to continue.": "Ingia tena ili kuendelea.",
  "The card page isn't available right now. Try M-Pesa, or try again in a minute.": "Ukurasa wa kadi haupatikani kwa sasa. Jaribu M-Pesa, au jaribu tena baada ya dakika moja.",
  "The hold has ended. Start again from your cart.": "Muda wa kukuwekea umeisha. Anza tena kutoka kwenye kikapu.",
  "This order can't be paid any more.": "Oda hii haiwezi kulipwa tena.",
  "We've already sent it again. Use the paybill number, or wait for the prompt.": "Tumeshalituma tena. Tumia namba ya paybill, au subiri ombi lifike.",
  // cart (lib/cart)
  "Choose one option per upgrade.": "Chagua chaguo moja kwa kila nyongeza.",
  "Partner items are confirmed with you before payment. Ask us on WhatsApp for now.": "Bidhaa za mshirika huthibitishwa nawe kabla ya malipo. Kwa sasa tuulize kwa WhatsApp.",
  "That item is no longer available.": "Bidhaa hiyo haipatikani tena.",
  "That item is no longer on the store.": "Bidhaa hiyo haipo tena dukani.",
  // sign-in
  "Enter a Kenyan mobile number, like 0712 345 678.": "Weka namba ya simu ya Kenya, kama 0712 345 678.",
  "Tell us your name, as it should appear on receipts.": "Tuambie jina lako, kama linavyopaswa kuonekana kwenye risiti.",
  "That code has expired. Ask for a new one.": "Namba hiyo ya siri imeisha muda. Omba mpya.",
  "Too many wrong tries. Ask for a new code.": "Umekosea mara nyingi sana. Omba namba mpya.",
};

/** Patterns with numbers in them. */
const SW_PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^The price has changed since you added this\. The new total is KES ([\d,]+)\. Check it and pay again\.$/, (_, p) => `Bei imebadilika tangu uiweke. Jumla mpya ni KES ${p}. Iangalie kisha ulipe tena.`],
  [/^That code isn't right\. (\d+) tr(?:y|ies) left\.$/, (_, n) => `Namba hiyo si sahihi. Umebaki na majaribio ${n}.`],
  [/^Too many codes for this number\. Try again in (\d+) minutes\.$/, (_, n) => `Namba nyingi sana zimetumwa kwa simu hii. Jaribu tena baada ya dakika ${n}.`],
];

export function translateMessage(msg: string | undefined, lang: Lang): string | undefined {
  if (!msg || lang === "en") return msg;
  if (SW[msg]) return SW[msg];
  for (const [re, f] of SW_PATTERNS) {
    const m = msg.match(re);
    if (m) return f(...m);
  }
  return msg;
}

/** The shopper's language inside a server action: the page they came from, else their saved choice. */
export async function actionLang(): Promise<Lang> {
  const referer = (await headers()).get("referer");
  if (referer) {
    try {
      const path = new URL(referer).pathname;
      if (path === "/sw" || path.startsWith("/sw/")) return "sw";
    } catch {
      /* ignore */
    }
  }
  return asLang((await cookies()).get(LANG_COOKIE)?.value);
}

/** Translates every value of an errors object (field → message). */
export function translateErrors<T extends Record<string, string | undefined>>(errors: T, lang: Lang): T {
  if (lang === "en") return errors;
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, translateMessage(v, lang)])) as T;
}
