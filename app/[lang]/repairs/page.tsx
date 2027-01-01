import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { getRepairServices } from "@/lib/erp/repairs";
import { KES_NUMBER } from "@/lib/format";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    title: "Laptop and desktop repairs in Nairobi",
    description: "Laptop and desktop repairs at Deed: a diagnosis report with photos, a written quote you approve before work starts, quality checks before collection and a 3-month repair warranty.",
    crumb: "Repairs",
    eyebrow: "Repairs",
    h1a: "Laptop and",
    h1b: "desktop repairs.",
    sub: "Diagnosis report with photos, a written quote you approve before work starts, quality checks before collection, 3-month repair warranty.",
    book: "Book a repair ↗",
    track: "Track a repair",
    note: "Booking opens Deed's repair page. Signed in? You won't be asked for your details again. Tracking needs only the job number and your phone number.",
    cols: { name: "Common repair", from: "From", time: "Typical time" },
    diagnosis: (a: string) => `Diagnosis KES ${a}`,
    sameDay: "Same day",
    days: (a: number, b: number) => (a === b ? `${a} ${a === 1 ? "day" : "days"}` : `${a}–${b} days`),
    unavailable: "Repair prices are on their way. Book a repair and we'll quote before any work starts.",
    under: "Under warranty? Repairs covered by your warranty are free; we check cover when the device arrives.",
  },
  sw: {
    title: "Matengenezo ya laptop na kompyuta Nairobi",
    description: "Matengenezo ya laptop na kompyuta kwa Deed: ripoti ya uchunguzi yenye picha, bei ya maandishi unayoidhinisha kabla kazi haijaanza, ukaguzi kabla ya kuchukua na dhamana ya matengenezo ya miezi 3.",
    crumb: "Matengenezo",
    eyebrow: "Matengenezo",
    h1a: "Matengenezo ya laptop",
    h1b: "na kompyuta.",
    sub: "Ripoti ya uchunguzi yenye picha, bei ya maandishi unayoidhinisha kabla kazi haijaanza, ukaguzi kabla ya kuchukua, dhamana ya matengenezo ya miezi 3.",
    book: "Weka miadi ya matengenezo ↗",
    track: "Fuatilia matengenezo",
    note: "Kuweka miadi kunafungua ukurasa wa matengenezo wa Deed. Umeingia? Hutaulizwa taarifa zako tena. Kufuatilia kunahitaji namba ya kazi na namba yako ya simu tu.",
    cols: { name: "Matengenezo ya kawaida", from: "Kuanzia", time: "Muda wa kawaida" },
    diagnosis: (a: string) => `Uchunguzi KES ${a}`,
    sameDay: "Siku hiyo hiyo",
    days: (a: number, b: number) => (a === b ? `Siku ${a}` : `Siku ${a}–${b}`),
    unavailable: "Bei za matengenezo zinakuja. Weka miadi nasi tutakupa bei kabla kazi yoyote haijaanza.",
    under: "Iko chini ya dhamana? Matengenezo yanayolipwa na dhamana ni bure; tunakagua dhamana kifaa kikifika.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/repairs">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/repairs") };
}

/** Repair services (A1.16): what Deed repairs, from what price, and the way into the ERP's repair booking. */
export default async function RepairsPage({ params }: PageProps<"/[lang]/repairs">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const services = await getRepairServices().catch(() => []);
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/repairs" }]} />
      <section className="split-hero repairs-hero">
        <div className="split-copy">
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="t-display">
            {t.h1a}
            <br />
            {t.h1b}
          </h1>
          <p className="hero-sub">{t.sub}</p>
          <div className="action-row">
            <a href="/api/portal?to=repair_new&back=/account/repairs" className="btn btn-secondary btn-lg">
              {t.book}
            </a>
            <Link href="/repairs/track" className="text-link">
              {t.track} ›
            </Link>
          </div>
          <p className="t-small t-muted" style={{ marginTop: 12 }}>
            {t.note}
          </p>
        </div>
        <div className="card repairs-card">
          {services.length ? (
            <table className="table repairs-table">
              <thead>
                <tr>
                  <th scope="col">{t.cols.name}</th>
                  <th scope="col">{t.cols.from}</th>
                  <th scope="col">{t.cols.time}</th>
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.name}>
                    <th scope="row">{s.name}</th>
                    <td>{s.diagnosisOnly ? t.diagnosis(KES_NUMBER.format(s.from)) : `KES ${KES_NUMBER.format(s.from)}`}</td>
                    <td>{s.daysMax === 0 ? t.sameDay : t.days(s.daysMin, s.daysMax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="t-body2">{t.unavailable}</p>
          )}
          <p className="t-small t-muted" style={{ marginTop: 14 }}>
            {t.under}
          </p>
        </div>
      </section>
    </div>
  );
}
