import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { AssistantChat } from "@/components/ai/AssistantChat";
import { AI_TEXT } from "@/components/ai/text";
import { Icon } from "@/components/Icon";
import { assistantMode } from "@/lib/ai/assistant";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { whatsappLink } from "@/lib/site";
import "./assistant.css";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Ask Deed: shopping assistant",
    description: "Tell Deed's shopping assistant what you need a laptop, printer or part for, and your budget. It answers with real products in stock at today's prices.",
    eyebrow: "Shopping assistant",
    h1: "Ask Deed",
    lede: "Not sure which specification you need? Describe what it's for. The assistant only suggests products in Deed's catalogue, at the prices on this site.",
    whatsapp: "Hello Deed, I was using the shopping assistant and need help choosing.",
    browse: "Prefer to look yourself?",
    laptops: "Browse laptops",
    parts: "Parts finder",
  },
  sw: {
    title: "Uliza Deed: msaidizi wa ununuzi",
    description: "Mweleze msaidizi wa ununuzi wa Deed unahitaji laptop, printa au kipuri kwa kazi gani, na bajeti yako. Anajibu kwa bidhaa halisi zilizopo kwa bei za leo.",
    eyebrow: "Msaidizi wa ununuzi",
    h1: "Uliza Deed",
    lede: "Huna uhakika unahitaji sifa gani? Eleza utakitumia kwa nini. Msaidizi anapendekeza bidhaa zilizo kwenye katalogi ya Deed tu, kwa bei za tovuti hii.",
    whatsapp: "Habari Deed, nilikuwa natumia msaidizi wa ununuzi na ninahitaji msaada kuchagua.",
    browse: "Ungependa kuangalia mwenyewe?",
    laptops: "Angalia laptop",
    parts: "Tafuta vipuri",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/ai">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/ai") };
}

/**
 * AI shopping assistant (A1.7). Helps a customer who doesn't know the
 * specification they need, then hands them a cart. Answers come from the
 * catalogue tools only (search, price and stock, compatibility rules).
 */
export default async function AssistantPage({ params, searchParams }: PageProps<"/[lang]/ai">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const q = (await searchParams).q;
  const initialQuery = typeof q === "string" ? q.slice(0, 300) : undefined;
  return (
    <div className="container ai-page">
      <header className="ai-head">
        <p className="eyebrow">{t.eyebrow}</p>
        <h1 className="t-h1">{t.h1}</h1>
        <p className="t-body2">{t.lede}</p>
        <p className="ai-alt">
          {t.browse} <Link href="/c/laptops">{t.laptops}</Link> · <Link href="/parts">{t.parts}</Link>
        </p>
      </header>
      <AssistantChat
        t={AI_TEXT[lang]}
        initialQuery={initialQuery}
        whatsapp={whatsappLink(t.whatsapp)}
        mode={assistantMode()}
        icons={{ cart: <Icon name="cart-shopping" />, check: <Icon name="check" />, back: <Icon name="chevron-left" />, comment: <Icon name="comment" />, headset: <Icon name="headset" />, whatsapp: <Icon name="whatsapp" /> }}
      />
    </div>
  );
}
