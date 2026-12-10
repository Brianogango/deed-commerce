import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { Planner } from "@/components/plans/Planner";
import { availability, currentPrice } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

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
    howEyebrow: "How it works",
    howTitle: "Save, then collect.",
    lock: "Lock a specification",
    lockText: "You save toward a model, build and grade, not one machine. When it's paid, we allocate a tested unit that meets it.",
    topUp: "Top up any day",
    topUpText: "Pay by M-Pesa against your plan number, from KES 500. We send reminders by SMS on your schedule.",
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
    howEyebrow: "Jinsi inavyofanya kazi",
    howTitle: "Weka akiba, kisha chukua.",
    lock: "Funga vipimo",
    lockText: "Unaweka akiba kwa modeli, vipimo na daraja, si mashine moja. Ukimaliza kulipa, tunakutengea kifaa kilichopimwa kinachotimiza vipimo hivyo.",
    topUp: "Ongeza siku yoyote",
    topUpText: "Lipa kwa M-Pesa ukitumia namba ya mpango wako, kuanzia KES 500. Tunakutumia vikumbusho kwa SMS kwa ratiba yako.",
    prices: "Bei inaweza kukusaidia tu",
    pricesText: "Bei ikishuka unapoweka akiba, unalipa bei ya chini. Ikipanda, unachagua: ongeza, badilisha bidhaa au upate akiba yako.",
    notLoan: "Lipa Pole Pole ni akiba, si mkopo: Deed haikopeshi kamwe. Kulipa baadaye kupitia mshirika wa fedha mwenye leseni kunaweza kutolewa kando, na masharti ya mshirika yakionyeshwa kabla hujakubali.",
  },
});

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
  // Deed-tested renewed laptops first (the design opens on one), then the rest cheapest first.
  const products = (await getProducts())
    .filter((p) => p.departmentSlug === "laptops" && availability(p).orderable)
    .sort((a, b) => Number(Boolean(b.unit)) - Number(Boolean(a.unit)) || currentPrice(a) - currentPrice(b));
  const options = products.map((p) => {
    // Short name for the planner; ERP names run long ("Model - spec - spec - …").
    const [model, ...rest] = p.name.split(/ — | - /);
    return {
      id: p.id,
      name: p.unit ? `${model} · ${t.grade} ${p.unit.passport.grade}` : (model ?? p.name),
      detail: (p.unit ? p.name.split(" — ")[1] : rest.join(" · ")) ?? "",
      price: currentPrice(p),
      image: p.images[0]?.url,
    };
  });
  const initial = (await searchParams).product;

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Lipa Pole Pole", href: "/lipa-pole-pole" }]} />
      <section className="split-hero lpp-hero">
        <div className="split-copy">
          <p className="eyebrow">Lipa Pole Pole</p>
          <h1 className="t-display lpp-title">
            {t.h1a}
            <br />
            <span className="t-cyan-text">{t.h1b}</span>
          </h1>
          <p className="hero-sub">{t.sub}</p>
          <div className="action-row">
            <Link href={`/account/lipa-pole-pole/new${typeof initial === "string" ? `?product=${initial}` : ""}`} className="btn btn-secondary btn-lg">
              {t.start}
            </Link>
            <a href="#how" className="text-link">
              {t.how}
            </a>
          </div>
        </div>
        <Planner options={options} initialId={typeof initial === "string" ? initial : undefined} icon={<Icon name="laptop" />} />
      </section>

      <section className="section" id="how" aria-labelledby="how-title">
        <p className="eyebrow">{t.howEyebrow}</p>
        <h2 className="t-h2" id="how-title" style={{ margin: "8px 0 20px" }}>
          {t.howTitle}
        </h2>
        <ul className="service-grid">
          <li className="card">
            <span className="dept-circle">
              <Icon name="laptop" />
            </span>
            <h3 className="t-h3">{t.lock}</h3>
            <p className="t-body2">{t.lockText}</p>
          </li>
          <li className="card">
            <span className="dept-circle">
              <Icon name="mobile-screen-button" />
            </span>
            <h3 className="t-h3">{t.topUp}</h3>
            <p className="t-body2">{t.topUpText}</p>
          </li>
          <li className="card">
            <span className="dept-circle">
              <Icon name="tag" />
            </span>
            <h3 className="t-h3">{t.prices}</h3>
            <p className="t-body2">{t.pricesText}</p>
          </li>
        </ul>
        <p className="notice notice-info" style={{ marginTop: 20 }}>
          <Icon name="shield-halved" />
          <span>{t.notLoan}</span>
        </p>
      </section>
    </div>
  );
}
