import { asLang, isTranslated, type Lang, LANGS, localePath } from "./config";
import { type Dict, en } from "./en";
import { sw } from "./sw";
import { site } from "../site";
import { withRules } from "../shop-rules";

export type { Dict, Lang };
export { asLang, LANGS, localePath };

export function dict(lang: Lang): Dict {
  const d = lang === "sw" ? sw : en;
  // No M-Pesa prompts of our own (MPESA_PROMPTS=off, lib/erp/commerce.ts): everything is paid on Pesapal's
  // page, so the words that promise a prompt, or call that page "card", say what happens instead.
  if (!process.env.ERP_BASE_URL || (process.env.MPESA_PROMPTS ?? "").trim().toLowerCase() !== "off") return withRules(d);
  return withRules((onePage[lang] ??= payOnOnePage(d, ONE_PAGE[lang])));
}

const ONE_PAGE = {
  en: {
    buy: "Buy now",
    method: "Pay online",
    hint: "M-Pesa · Visa · Mastercard",
    payAmount: "Pay {amount}",
    pay: "Pay",
    note: "You'll pay by M-Pesa or card on Pesapal's secure page; Deed never sees your PIN or card number. Nothing is charged if you cancel there.",
    google: "Continue with Google or your email, no password needed. Your cart is saved.",
    email: "We'll email you a code, no password needed. Your cart is saved.",
    declined: "The payment was declined or cancelled. Nothing was charged.",
    again: "Try again",
    finishing: "Finishing your payment",
    waiting: "Waiting for Pesapal.",
    back: "Back to the payment page ›",
    safe: "Deed never sees your PIN or card number. We mark this paid only once the payment is booked. Closing this screen is safe.",
    charged: "If you were charged, we will match the payment and confirm by SMS; otherwise nothing is taken.",
  },
  sw: {
    buy: "Nunua sasa",
    method: "Lipa mtandaoni",
    hint: "M-Pesa · Visa · Mastercard",
    payAmount: "Lipa {amount}",
    pay: "Lipa",
    note: "Utalipa kwa M-Pesa au kadi kwenye ukurasa salama wa Pesapal; Deed haioni PIN wala namba ya kadi yako. Hutozwi chochote ukighairi huko.",
    google: "Endelea na Google au barua pepe yako, bila nenosiri. Kikapu chako kimehifadhiwa.",
    email: "Tutakutumia msimbo kwa barua pepe, bila nenosiri. Kikapu chako kimehifadhiwa.",
    declined: "Malipo yalikataliwa au kughairiwa. Hujatozwa chochote.",
    again: "Jaribu tena",
    finishing: "Tunakamilisha malipo yako",
    waiting: "Tunasubiri Pesapal.",
    back: "Rudi kwenye ukurasa wa malipo ›",
    safe: "Deed haioni PIN wala namba ya kadi yako. Tunaweka oda kuwa imelipwa malipo yakishathibitishwa tu. Ni salama kufunga ukurasa huu.",
    charged: "Ikiwa ulitozwa, tutalinganisha malipo na kuthibitisha kwa SMS; vinginevyo hakuna kilichochukuliwa.",
  },
} as const;

const onePage: Partial<Record<Lang, Dict>> = {};

function payOnOnePage(d: Dict, w: Record<keyof (typeof ONE_PAGE)["en"], string>): Dict {
  return {
    ...d,
    buy: { ...d.buy, buyMpesa: w.buy },
    config: { ...d.config, buyMpesa: w.buy },
    checkout: { ...d.checkout, card: w.method, cardHint: w.hint, payCard: w.payAmount, payByCard: w.pay, cardNote: w.note },
    auth: { ...d.auth, checkoutSub: w.google, checkoutSubNoGoogle: w.email },
    payment: { ...d.payment, cardDeclined: w.declined, cardAgain: w.again, finishingCard: w.finishing, waitingProvider: w.waiting, backCardPage: w.back, cardSafe: w.safe, cardCharged: w.charged },
  };
}

/** The picture link previews show (WhatsApp, Facebook, X, Google Discover) when a page has none of its own. */
export const DEFAULT_SHARE_IMAGE = { url: "/brand/og.png", width: 1200, height: 630, alt: "Deed Technologies" };

export type ShareImage = { url: string; width?: number; height?: number; alt?: string };

/**
 * A product's own first photo for link previews. Illustrations (stand-ins) and SVGs are skipped: WhatsApp and
 * Facebook don't show SVG, and a drawing shouldn't stand in for the product when it's shared.
 */
export function productShareImage(images: { url: string; alt: string; width: number; height: number }[], name: string): ShareImage | undefined {
  const img = images.find((i) => !i.url.startsWith("/standin/") && !/\.svg(?:$|\?)/i.test(i.url));
  return img ? { url: img.url, width: img.width, height: img.height, alt: img.alt || name } : undefined;
}

/**
 * Per-page addresses: canonical in its own language, hreflang to both; untranslated /sw pages stay out of search.
 * Also the link preview (Open Graph): page address, language, site name and a picture. Next.js replaces a parent's
 * openGraph object whole rather than merging it, so every page gets the full set here.
 */
export function pageMeta(lang: Lang, path: string, share?: { image?: ShareImage; type?: "website" | "article" }) {
  const translated = isTranslated(path);
  const canonical = localePath(lang, path);
  return {
    alternates: {
      canonical,
      languages: translated ? { "en-KE": path, "sw-KE": localePath("sw", path), "x-default": path } : undefined,
    },
    openGraph: {
      type: share?.type ?? "website",
      url: canonical,
      siteName: site.name,
      locale: lang === "sw" ? "sw_KE" : "en_KE",
      images: [share?.image ?? DEFAULT_SHARE_IMAGE],
    },
    // Always said outright. The layout keeps Kiswahili out of search until a page says it is translated, so leaving
    // this out on a translated page inherited "noindex" and hid every Kiswahili page from Google.
    robots: !site.indexable ? { index: false, follow: false } : { index: lang !== "sw" || translated, follow: true },
  };
}

/** Dates in the shopper's language, Nairobi time. */
export function locale(lang: Lang): string {
  return lang === "sw" ? "sw-KE" : "en-GB";
}
