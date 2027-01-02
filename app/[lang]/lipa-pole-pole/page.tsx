import { missingKeyboard } from "@/lib/listing-details";
import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HomePhoto } from "@/components/HomePhoto";
import { Icon, type IconName } from "@/components/Icon";
import { Planner } from "@/components/plans/Planner";
import { modelName, availability, currentPrice, oneCardPerModel } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { PLAN_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Lipa Pole Pole: save for a laptop",
    description: "Save for a tested laptop with Lipa Pole Pole: lock the specification, top up by M-Pesa whenever you can, and collect the day it's paid. No interest, no credit check.",
    grade: "Grade",
    h1a: "Save for it.",
    h1b: "Pay as you earn.",
    sub: "Pick the laptop, lock its spec and top up by M-Pesa whenever you can. Collect the day it's paid. No interest, no credit check.",
    start: "Start a plan",
    how: "How it works ›",
    proof: ["No interest", "No credit check", "Top up from KES {minTopUp} by M-Pesa", "Collect the day it's paid"],
    planEyebrow: "Plan it",
    planTitle: "See what you'd save each month.",
    planText: "Pick a laptop and how long you want to take. You can pay any amount, any day: the plan only shows the pace.",
    howEyebrow: "How it works",
    howTitle: "Save, then collect.",
    lock: "Lock a specification",
    lockText: "You save toward a model, build and grade, not one machine. When it's paid, we allocate a tested unit that meets it.",
    topUp: "Top up any day",
    topUpText: "Pay by M-Pesa against your plan number, from KES {minTopUp}. We send reminders by SMS on your schedule.",
    prices: "Prices can only help you",
    pricesText: "If the price falls while you save, you pay the lower price. If it rises, you choose: top up, change product or get your savings back.",
    notLoan: "Lipa Pole Pole is saving, not a loan: Deed never lends. Pay-later through a licensed financing partner may be offered separately, with the partner's terms shown before you accept.",
  },
  sw: {
    title: "Lipa Pole Pole: weka akiba ya laptop",
    description: "Weka akiba ya laptop iliyopimwa kwa Lipa Pole Pole: funga vipimo, ongeza kwa M-Pesa wakati wowote unapoweza, na uichukue siku utakapomaliza kulipa. Hakuna riba, hakuna ukaguzi wa mkopo.",
    grade: "Daraja",
    h1a: "Iwekee akiba.",
    h1b: "Lipa kadiri unavyopata.",
    sub: "Chagua laptop, funga vipimo vyake na uongeze kwa M-Pesa wakati wowote unapoweza. Ichukue siku utakapomaliza kulipa. Hakuna riba, hakuna ukaguzi wa mkopo.",
    start: "Anza mpango",
    how: "Jinsi inavyofanya kazi ›",
    proof: ["Hakuna riba", "Hakuna ukaguzi wa mkopo", "Ongeza kuanzia KES {minTopUp} kwa M-Pesa", "Ichukue siku utakapomaliza kulipa"],
    planEyebrow: "Panga",
    planTitle: "Ona kiasi cha kuweka kila mwezi.",
    planText: "Chagua laptop na muda unaotaka kuchukua. Unaweza kulipa kiasi chochote, siku yoyote: mpango unaonyesha kasi tu.",
    howEyebrow: "Jinsi inavyofanya kazi",
    howTitle: "Weka akiba, kisha chukua.",
    lock: "Funga vipimo",
    lockText: "Unaweka akiba kwa modeli, vipimo na daraja, si mashine moja. Ukimaliza kulipa, tunakutengea kifaa kilichopimwa kinachotimiza vipimo hivyo.",
    topUp: "Ongeza siku yoyote",
    topUpText: "Lipa kwa M-Pesa ukitumia namba ya mpango wako, kuanzia KES {minTopUp}. Tunakutumia vikumbusho kwa SMS kwa ratiba yako.",
    prices: "Bei inaweza kukusaidia tu",
    pricesText: "Bei ikishuka unapoweka akiba, unalipa bei ya chini. Ikipanda, unachagua: ongeza, badilisha bidhaa au upate akiba yako.",
    notLoan: "Lipa Pole Pole ni akiba, si mkopo: Deed haikopeshi kamwe. Kulipa baadaye kupitia mshirika wa fedha mwenye leseni kunaweza kutolewa kando, na masharti ya mshirika yakionyeshwa kabla hujakubali.",
  },
});

const PROOF_ICONS: IconName[] = ["piggy-bank", "check", "mobile-screen-button", "calendar-days"];

export async function generateMetadata({ params }: PageProps<"/[lang]/lipa-pole-pole">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/lipa-pole-pole") };
}

/**
 * Lipa Pole Pole (A1.18): save, then collect. Never shown as a monthly price
 * on a product (§14.6); the planner lives here.
 */
export default async function LipaPolePolePage({ params, searchParams }: PageProps<"/[lang]/lipa-pole-pole">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  // One option per renewed model (oneCardPerModel): the same laptop listed per tested unit would repeat.
  const products = oneCardPerModel((await getProducts()).filter((p) => p.departmentSlug === "laptops" && availability(p).orderable));
  const options = products.sort((a, b) => currentPrice(a) - currentPrice(b)).map((p) => ({
    id: p.id,
    label: [
      modelName(p.name).split(",")[0]!.slice(0, 66).trim(),
      p.attributes.memory, p.attributes.storage,
      missingKeyboard(p.name) ? (lang === "sw" ? "Haina kibodi" : "No keyboard") : "",
      p.unit ? `${t.grade} ${p.unit.passport.grade}` : "",
      `KES ${currentPrice(p).toLocaleString("en-KE")}`,
    ].filter(Boolean).join(" · "),
    price: currentPrice(p),
  }));
  const raw = (await searchParams).product;
  // Only a product on the list carries on into the plan link.
  const initial = typeof raw === "string" && options.some((o) => o.id === raw) ? raw : undefined;
  const startHref = `/account/lipa-pole-pole/new${initial ? `?product=${encodeURIComponent(initial)}` : ""}`;

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Lipa Pole Pole", href: "/lipa-pole-pole" }]} />

      <section className="lp-hero" aria-labelledby="lpp-title">
        <HomePhoto photo={PLAN_PHOTOS.hero} sizes="(max-width: 1240px) 100vw, 1240px" className="lp-hero-photo" priority />
        <div className="lp-hero-copy">
          <p className="eyebrow">Lipa Pole Pole</p>
          <h1 className="lp-hero-title" id="lpp-title">
            {t.h1a}
            <br />
            <span className="lp-hero-accent">{t.h1b}</span>
          </h1>
          <p className="lp-hero-sub">{t.sub}</p>
          <div className="lp-hero-actions">
            <Link href={startHref} className="btn btn-light btn-lg">
              {t.start} <Icon name="arrow-right" />
            </Link>
            <a href="#how" className="lp-hero-link">
              {t.how}
            </a>
          </div>
        </div>
        <ul className="lp-proof">
          {t.proof.map((p, i) => (
            <li key={p}>
              <Icon name={PROOF_ICONS[i] ?? "check"} />
              {p}
            </li>
          ))}
        </ul>
      </section>

      <section className="section lp-quote" aria-labelledby="lpp-plan">
        <div className="lp-plain-side">
          <p className="eyebrow">{t.planEyebrow}</p>
          <h2 className="t-h2" id="lpp-plan">
            {t.planTitle}
          </h2>
          <p className="t-body2">{t.planText}</p>
        </div>
        <Planner options={options} initialId={initial} />
      </section>

      <section className="section" id="how" aria-labelledby="how-title">
        <div className="lp-head">
          <p className="eyebrow">{t.howEyebrow}</p>
          <h2 className="t-h2" id="how-title">
            {t.howTitle}
          </h2>
        </div>
        <ol className="lp-steps">
          {(
            [
              [t.lock, t.lockText, "laptop"],
              [t.topUp, t.topUpText, "mobile-screen-button"],
              [t.prices, t.pricesText, "tag"],
            ] as const
          ).map(([title, text, icon]) => (
            <li key={title}>
              <span className="lp-step-n" aria-hidden="true">
                <Icon name={icon} />
              </span>
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ol>
        <p className="notice notice-info" style={{ marginTop: 20 }}>
          <Icon name="shield-halved" />
          <span>{t.notLoan}</span>
        </p>
      </section>
    </div>
  );
}
