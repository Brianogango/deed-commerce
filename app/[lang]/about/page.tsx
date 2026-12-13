import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { availability } from "@/lib/catalog";
import { getLocations, getProducts } from "@/lib/erp/client";
import type { Location, Product } from "@/lib/erp/types";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { RENEWED_RETURN_DAYS } from "@/lib/return-rules";
import { site, whatsappLink } from "@/lib/site";

export const revalidate = 3600;

const WARRANTY_MONTHS = 6;

/**
 * About us. Everything on this page is something the store already does and shows elsewhere
 * (the bench test, the warranty and returns, M-Pesa, collection, Deed Xpress, IT services),
 * and the numbers are read live from the ERP. Deed's own story and team are not in the repo:
 * until Deed writes them, those two sections show only on test sites, as marked gaps, and the
 * live site leaves them out rather than guess.
 */
const STORY: { en: string[]; sw: string[] } | null = null;

const T = texts({
  en: {
    title: "About Deed Technologies",
    description: "Deed Technologies sells bench-tested renewed laptops, new office IT and IT services in Nairobi, with every test result, price and stock level shown as it is.",
    crumb: "About us",
    eyebrow: "About Deed",
    h1: "Technology you can check before you buy.",
    sub: "Deed Technologies sells tested renewed laptops, new office IT and IT services in Nairobi. We show you the test results, the real stock and the real price, so you know exactly what you are getting.",
    shopRenewed: "Shop renewed laptops",
    talk: "Talk to us on WhatsApp",
    todayLabel: "Deed today",
    today: "Today at Deed",
    stats: {
      renewed: (n: number) => (n === 1 ? "renewed laptop tested and in stock" : "renewed laptops tested and in stock"),
      shops: (n: number) => (n === 1 ? "Deed shop with repairs on site" : "Deed shops with repairs on site"),
      points: (n: number) => (n === 1 ? "Deed Xpress collection point" : "Deed Xpress collection points"),
      warranty: "month warranty on renewed laptops",
    },
    liveNote: "Counted live from our stock system.",
    doEyebrow: "What we do",
    doTitle: "One place for your laptop, your office and the people who keep them running.",
    what: {
      renewed: ["Renewed laptops", "Business laptops tested on our own bench and graded A or B. Each one has its own page with its test results and photos of that exact machine.", "/renewed", "See renewed laptops"],
      newIt: ["New office IT", "New laptops, desktops, printers, CCTV, networking, software and parts, with what is in stock at Deed shown first.", "/", "Browse the store"],
      services: ["IT services", "Support contracts, CCTV and network installation, and device setup for offices across Nairobi.", "/services", "See IT services"],
      repairs: ["Repairs", "Repairs in our workshop, with prices from and typical times up front, and every job trackable by its number.", "/repairs", "See repairs"],
      business: ["For business", "Business accounts with quotes, approvals and statements, so a whole office can buy in one place.", "/business", "For business"],
      xpress: ["Deed Xpress", "A network of partner shops that hold your order until you come, and earn from every collection and sale.", "/xpress", "Find a point"],
    },
    howEyebrow: "How we work",
    howTitle: "Four promises behind every order.",
    how: [
      ["We test before we sell", "Every renewed laptop goes through our bench test. The results are published on its page as a unit passport, with the technician's name and the date. Grades come only from our own test.", "/guides/how-deed-tests-renewed-laptops", "How we test"],
      ["What you see is what we have", "Prices, stock and grades on this site come straight from Deed's own stock system. We never make up a price, a stock level or a grade.", "/help/grades", "Read the grade guide"],
      ["We stand behind it", `Renewed laptops come with a ${WARRANTY_MONTHS}-month warranty, repaired by Deed, and ${RENEWED_RETURN_DAYS} days to return them for any reason.`, "/help#warranty", "Warranty and returns"],
      ["Pay and collect your way", "Pay by M-Pesa, collect the same day at a Deed shop or a Deed Xpress point, or get delivery.", "/help#collection", "Delivery and collection"],
    ],
    storyEyebrow: "Our story",
    storyTitle: "Where Deed comes from.",
    teamEyebrow: "Our team",
    teamTitle: "The people behind Deed.",
    gap: "Test site only: this section is hidden on the live site until Deed supplies the text.",
    storyNeeds: "Needed from Deed: when and why Deed was founded, by whom, the mission in Deed's own words, and where Deed is heading (for example, growth across Kenya and East Africa, and work with young people, if Deed wants to say so).",
    teamNeeds: "Needed from Deed: the directors' names, roles and photos, and the staff who should appear, each with their consent and a photo.",
    visitEyebrow: "Visit us",
    visitTitle: "Come and see the laptop before you pay.",
    visitText: "Come to a Deed shop to see and try a laptop before you pay. Pay by M-Pesa and take it home the same day.",
    openMaps: "Open in Maps ›",
    contactTitle: "Talk to a person",
    contactText: "Questions about a laptop, an order or your office IT? Our team answers on WhatsApp, by phone and by email.",
    callOr: "Call or WhatsApp",
  },
  sw: {
    title: "Kuhusu Deed Technologies",
    description: "Deed Technologies inauza laptop zilizokaguliwa kwenye benchi, vifaa vipya vya IT vya ofisi na huduma za IT Nairobi, kila matokeo ya ukaguzi, bei na idadi ya stoki ikionyeshwa kama ilivyo.",
    crumb: "Kuhusu sisi",
    eyebrow: "Kuhusu Deed",
    h1: "Teknolojia unayoweza kuikagua kabla ya kununua.",
    sub: "Deed Technologies inauza laptop zilizotumika na kukaguliwa, vifaa vipya vya IT vya ofisi na huduma za IT Nairobi. Tunakuonyesha matokeo ya ukaguzi, stoki halisi na bei halisi, ili ujue hasa unachopata.",
    shopRenewed: "Nunua laptop zilizokaguliwa",
    talk: "Ongea nasi kwa WhatsApp",
    todayLabel: "Deed leo",
    today: "Leo kwa Deed",
    stats: {
      renewed: () => "laptop zilizokaguliwa na zipo dukani",
      shops: (n: number) => (n === 1 ? "duka la Deed lenye matengenezo papo hapo" : "maduka ya Deed yenye matengenezo papo hapo"),
      points: (n: number) => (n === 1 ? "kituo cha kuchukua cha Deed Xpress" : "vituo vya kuchukua vya Deed Xpress"),
      warranty: "miezi ya dhamana kwa laptop zilizokaguliwa",
    },
    liveNote: "Zimehesabiwa moja kwa moja kutoka mfumo wetu wa stoki.",
    doEyebrow: "Tunachofanya",
    doTitle: "Mahali pamoja kwa laptop yako, ofisi yako na watu wanaozifanya ziendelee kufanya kazi.",
    what: {
      renewed: ["Laptop zilizokaguliwa", "Laptop za biashara zilizokaguliwa kwenye benchi letu na kupewa daraja A au B. Kila moja ina ukurasa wake wenye matokeo ya ukaguzi na picha za mashine hiyo hasa.", "/renewed", "Ona laptop zilizokaguliwa"],
      newIt: ["Vifaa vipya vya ofisi", "Laptop mpya, kompyuta za mezani, printa, CCTV, mitandao, programu na vipuri, vilivyo kwa Deed vikionyeshwa kwanza.", "/", "Tazama duka"],
      services: ["Huduma za IT", "Mikataba ya huduma, kufunga CCTV na mitandao, na kuandaa vifaa kwa ofisi kote Nairobi.", "/services", "Ona huduma za IT"],
      repairs: ["Matengenezo", "Matengenezo kwenye karakana yetu, bei za kuanzia na muda wa kawaida vikionyeshwa mapema, na kila kazi ikifuatiliwa kwa namba yake.", "/repairs", "Ona matengenezo"],
      business: ["Kwa biashara", "Akaunti za biashara zenye bei, idhini na taarifa za akaunti, ili ofisi nzima inunue mahali pamoja.", "/business", "Kwa biashara"],
      xpress: ["Deed Xpress", "Mtandao wa maduka washirika yanayokuhifadhia oda yako hadi utakapokuja, na yanapata kipato kwa kila uchukuaji na mauzo.", "/xpress", "Tafuta kituo"],
    },
    howEyebrow: "Tunavyofanya kazi",
    howTitle: "Ahadi nne nyuma ya kila oda.",
    how: [
      ["Tunakagua kabla ya kuuza", "Kila laptop iliyotumika inapitia ukaguzi wetu wa benchi. Matokeo yanachapishwa kwenye ukurasa wake kama pasipoti ya kifaa, pamoja na jina la fundi na tarehe. Madaraja yanatoka kwenye ukaguzi wetu tu.", "/guides/how-deed-tests-renewed-laptops", "Tunavyokagua"],
      ["Unachoona ndicho tulicho nacho", "Bei, stoki na madaraja kwenye tovuti hii yanatoka moja kwa moja kwenye mfumo wa stoki wa Deed. Hatubuni bei, idadi ya stoki wala daraja.", "/help/grades", "Soma mwongozo wa madaraja"],
      ["Tunasimama nayo", `Laptop zilizokaguliwa zina dhamana ya miezi ${WARRANTY_MONTHS}, zinatengenezwa na Deed, na siku ${RENEWED_RETURN_DAYS} za kuzirudisha kwa sababu yoyote.`, "/help#warranty", "Dhamana na urudishaji"],
      ["Lipa na uchukue upendavyo", "Lipa kwa M-Pesa, chukua siku hiyo hiyo kwenye duka la Deed au kituo cha Deed Xpress, au uletewe.", "/help#collection", "Kuletewa na kuchukua"],
    ],
    storyEyebrow: "Historia yetu",
    storyTitle: "Deed ilikotoka.",
    teamEyebrow: "Timu yetu",
    teamTitle: "Watu walio nyuma ya Deed.",
    gap: "Test site only: this section is hidden on the live site until Deed supplies the text.",
    storyNeeds: "Needed from Deed: when and why Deed was founded, by whom, the mission in Deed's own words, and where Deed is heading.",
    teamNeeds: "Needed from Deed: the directors' names, roles and photos, and the staff who should appear, each with their consent and a photo.",
    visitEyebrow: "Tutembelee",
    visitTitle: "Njoo uone laptop kabla ya kulipa.",
    visitText: "Njoo kwenye duka la Deed uone na ujaribu laptop kabla ya kulipa. Lipa kwa M-Pesa na uende nayo nyumbani siku hiyo hiyo.",
    openMaps: "Fungua kwenye Ramani ›",
    contactTitle: "Ongea na mtu",
    contactText: "Una swali kuhusu laptop, oda au IT ya ofisi yako? Timu yetu inajibu kwa WhatsApp, simu na barua pepe.",
    callOr: "Piga simu au WhatsApp",
  },
});

const WHAT_ICONS = { renewed: "laptop", newIt: "print", services: "headset", repairs: "screwdriver-wrench", business: "building", xpress: "store" } as const;
const HOW_ICONS = ["circle-check", "scale-balanced", "shield-halved", "mobile-screen-button"];

export async function generateMetadata({ params }: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/about") };
}

async function load(): Promise<{ products: Product[]; locations: Location[] }> {
  const [products, locations] = await Promise.all([getProducts().catch(() => []), getLocations().catch(() => [])]);
  return { products, locations };
}

export default async function AboutPage({ params }: PageProps<"/[lang]/about">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { products, locations } = await load();
  const renewedInStock = products.filter((p) => p.mode === "deed_renewed" && availability(p).orderable).length;
  const shops = locations.filter((l) => l.kind === "shop");
  const points = locations.filter((l) => l.kind === "xpress");
  const testSite = process.env.SITE_ENV !== "production";

  // Only numbers the ERP actually returned; a zero (or an unreachable ERP) is left out, not shown.
  const stats = [
    { n: renewedInStock, label: t.stats.renewed(renewedInStock) },
    { n: shops.length, label: t.stats.shops(shops.length) },
    { n: points.length, label: t.stats.points(points.length) },
  ].filter((s) => s.n > 0);
  const what = (Object.keys(WHAT_ICONS) as (keyof typeof WHAT_ICONS)[]).map((id) => {
    const [name, text, href, link] = t.what[id];
    return { id, icon: WHAT_ICONS[id], name, text, href: href ?? "/", link };
  });
  const story = STORY?.[lang];

  return (
    <div className="container about">
      <Breadcrumbs items={[{ name: t.crumb, href: "/about" }]} />

      <header className="about-hero">
        <div className="about-hero-text">
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="t-display">{t.h1}</h1>
          <p className="hero-sub">{t.sub}</p>
          <div className="about-actions">
            <Link href="/renewed" className="btn btn-primary btn-lg">
              {t.shopRenewed}
            </Link>
            <a href={whatsappLink("Hello Deed")} className="btn btn-outline btn-lg">
              <Icon name="whatsapp" /> {t.talk}
            </a>
          </div>
        </div>
        <aside className="about-today" aria-label={t.todayLabel}>
          <p className="about-today-title">{t.today}</p>
          <ul>
            {stats.map((s) => (
              <li key={s.label}>
                <strong>{s.n}</strong>
                <span>{s.label}</span>
              </li>
            ))}
            <li>
              <strong>{WARRANTY_MONTHS}</strong>
              <span>{t.stats.warranty}</span>
            </li>
          </ul>
          {stats.length ? <p className="about-today-note">{t.liveNote}</p> : null}
        </aside>
      </header>

      <section className="section" aria-labelledby="about-do">
        <p className="eyebrow">{t.doEyebrow}</p>
        <h2 className="t-h2 about-title" id="about-do">
          {t.doTitle}
        </h2>
        <ul className="about-what">
          {what.map((w) => (
            <li key={w.id}>
              <Link href={w.href} className="card about-what-card">
                <span className="about-icon">
                  <Icon name={w.icon} />
                </span>
                <h3 className="t-h3">{w.name}</h3>
                <p className="t-body2">{w.text}</p>
                <span className="about-link">
                  {w.link} <Icon name="arrow-right" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="section about-how" aria-labelledby="about-how">
        <div className="about-how-head">
          <p className="eyebrow">{t.howEyebrow}</p>
          <h2 className="t-h2 about-title" id="about-how">
            {t.howTitle}
          </h2>
        </div>
        <ol className="about-how-list">
          {t.how.map(([title, text, href, link], i) => (
            <li key={title}>
              <span className="about-icon about-icon-navy">
                <Icon name={HOW_ICONS[i] ?? "check"} />
              </span>
              <div>
                <h3 className="t-h3">{title}</h3>
                <p>{text}</p>
                <Link href={href ?? "/help"}>{link} ›</Link>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {story ? (
        <section className="section about-story" aria-labelledby="about-story">
          <p className="eyebrow">{t.storyEyebrow}</p>
          <h2 className="t-h2 about-title" id="about-story">
            {t.storyTitle}
          </h2>
          <div className="prose">
            {story.map((para) => (
              <p key={para}>{para}</p>
            ))}
          </div>
        </section>
      ) : testSite ? (
        <section className="section about-gap" aria-labelledby="about-story">
          <p className="eyebrow">{t.storyEyebrow}</p>
          <h2 className="t-h2 about-title" id="about-story">
            {t.storyTitle}
          </h2>
          <p className="about-gap-note">
            <Icon name="exclamation" /> {t.gap}
          </p>
          <p className="t-body2">{t.storyNeeds}</p>
        </section>
      ) : null}

      {testSite ? (
        <section className="section about-gap" aria-labelledby="about-team">
          <p className="eyebrow">{t.teamEyebrow}</p>
          <h2 className="t-h2 about-title" id="about-team">
            {t.teamTitle}
          </h2>
          <p className="about-gap-note">
            <Icon name="exclamation" /> {t.gap}
          </p>
          <p className="t-body2">{t.teamNeeds}</p>
        </section>
      ) : null}

      <section className="section about-visit" aria-labelledby="about-visit">
        <div>
          <p className="eyebrow">{t.visitEyebrow}</p>
          <h2 className="t-h2 about-title" id="about-visit">
            {t.visitTitle}
          </h2>
          <p className="t-body2">{t.visitText}</p>
          {shops.length ? (
            <ul className="location-list">
              {shops.map((l) => (
                <li key={l.id} className="card">
                  <Icon name="store" />
                  <div>
                    <strong>{l.name}</strong>
                    <p className="t-small">{l.address}</p>
                    <p className="t-small t-muted">{l.hours.map((h) => `${h.days} ${h.hours}`).join(" · ")}</p>
                    <a className="t-small" href={`https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`} rel="noopener">
                      {t.openMaps}
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="about-contact">
          <h3 className="t-h3">{t.contactTitle}</h3>
          <p>{t.contactText}</p>
          <a className="btn btn-primary" href={whatsappLink(site.whatsappGreeting || "Hello Deed")}>
            <Icon name="whatsapp" /> {t.callOr} {site.phoneDisplay}
          </a>
          <a className="about-contact-mail" href={`mailto:${site.email}`}>
            {site.email}
          </a>
          {site.supportHours ? <p className="t-small about-contact-hours">{site.supportHours}</p> : null}
        </div>
      </section>
    </div>
  );
}
