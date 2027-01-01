import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { getLocations } from "@/lib/erp/client";
import type { Location } from "@/lib/erp/types";
import { isOpenNow, openLine, opensLate, opensSunday, storeHolidays } from "@/lib/hours";
import { whatsappLink } from "@/lib/site";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Deed Xpress: collect near you",
    description: "Collect your Deed order at a Deed Xpress point near you, or become a Deed Xpress agent: KES 100 per collection plus 1.5% of each sale.",
    filters: { now: "Open now", late: "Open late", sunday: "Sundays" },
    h1: "Collect near you.",
    points: (n: number, towns: string) => `${n} ${n === 1 ? "point" : "points"} in ${towns} hold your order until you come.`,
    filter: "Filter",
    shop: "Deed shop · repairs on site",
    openNow: "Open now",
    closed: "Closed",
    noMatch: "No points match that right now.",
    showAll: "Show all",
    map: (n: number) => `Map of ${n} collection points`,
    collectHere: "Collect here",
    directions: "Directions ›",
    agentEyebrow: "Become a Deed Xpress agent",
    agentTitle: "Earn from your shop.",
    agentText: "Hold Deed parcels for customers and sell from the Deed catalogue. You earn",
    agentEarn: "KES 100 per collection plus 1.5% of each sale",
    agentPaid: ", paid to your verified M-Pesa number after the return window closes. You never handle Deed's money.",
    talk: "Talk to us about joining",
    apply: "Apply to become an agent",
  },
  sw: {
    title: "Deed Xpress: chukua karibu nawe",
    description: "Chukua oda yako ya Deed kwenye kituo cha Deed Xpress karibu nawe, au uwe wakala wa Deed Xpress: KES 100 kwa kila uchukuaji pamoja na 1.5% ya kila mauzo.",
    filters: { now: "Viko wazi sasa", late: "Vinafunga usiku", sunday: "Jumapili" },
    h1: "Chukua karibu nawe.",
    points: (n: number, towns: string) => `Vituo ${n} ${towns} vinakuhifadhia oda yako hadi utakapokuja.`,
    filter: "Chuja",
    shop: "Duka la Deed · matengenezo papo hapo",
    openNow: "Iko wazi sasa",
    closed: "Imefungwa",
    noMatch: "Hakuna kituo kinacholingana kwa sasa.",
    showAll: "Onyesha vyote",
    map: (n: number) => `Ramani ya vituo ${n} vya kuchukua`,
    collectHere: "Chukua hapa",
    directions: "Maelekezo ›",
    agentEyebrow: "Kuwa wakala wa Deed Xpress",
    agentTitle: "Pata kipato kutoka duka lako.",
    agentText: "Hifadhi vifurushi vya Deed kwa wateja na uuze kutoka katalogi ya Deed. Unapata",
    agentEarn: "KES 100 kwa kila uchukuaji pamoja na 1.5% ya kila mauzo",
    agentPaid: ", zinalipwa kwa namba yako ya M-Pesa iliyothibitishwa baada ya muda wa kurudisha kuisha. Hushiki pesa za Deed kamwe.",
    talk: "Ongea nasi kuhusu kujiunga",
    apply: "Omba kuwa wakala",
  },
});
type Filter = keyof typeof T.en.filters;

export async function generateMetadata({ params }: PageProps<"/[lang]/xpress">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/xpress") };
}

/** Projects the points onto the map panel, keeping a margin so pins never touch the edge. */
function project(points: Location[]) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const span = (a: number, b: number) => (b - a || 0.01);
  return (p: Location) => ({
    x: 12 + ((p.lng - minLng) / span(minLng, maxLng)) * 76,
    y: 14 + ((maxLat - p.lat) / span(minLat, maxLat)) * 70,
  });
}

/**
 * Deed Xpress: points and agents (A1.17). Only approved, active locations
 * appear; hours come from each location's record in the ERP.
 */
export default async function XpressPage({ params, searchParams }: PageProps<"/[lang]/xpress">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const FILTERS = t.filters;
  const sp = await searchParams;
  const filter = typeof sp.open === "string" && sp.open in FILTERS ? (sp.open as Filter) : undefined;
  const all = await getLocations().catch(() => [] as Location[]);
  const holidays = storeHolidays();
  const shown = all.filter((l) => (filter === "now" ? isOpenNow(l.hours) : filter === "late" ? opensLate(l.hours) : filter === "sunday" ? opensSunday(l.hours) : true));
  const selected = shown.find((l) => l.id === sp.point) ?? shown[0];
  const pos = all.length ? project(all) : () => ({ x: 50, y: 50 });
  const towns = [...new Set(all.map((l) => l.town))];
  const href = (q: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries({ open: filter, point: selected?.id, ...q }).filter((e): e is [string, string] => Boolean(e[1])));
    return s.toString() ? `/xpress?${s}` : "/xpress";
  };

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Deed Xpress", href: "/xpress" }]} />
      <header style={{ margin: "8px 0 24px" }}>
        <p className="eyebrow">Deed Xpress</p>
        <h1 className="t-display xpress-title">{t.h1}</h1>
        <p className="t-body2">{t.points(all.length, towns.join(", "))}</p>
      </header>

      <div className="xpress">
        <div className="card xpress-list">
          <nav className="chips" aria-label={t.filter} style={{ padding: "14px 14px 8px" }}>
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <Link key={f} href={href({ open: filter === f ? undefined : f, point: undefined })} className={`chip chip-sm${filter === f ? " is-selected" : ""}`} aria-current={filter === f ? "true" : undefined} scroll={false}>
                {FILTERS[f]}
              </Link>
            ))}
          </nav>
          {shown.length ? (
            <ul>
              {shown.map((l, i) => {
                const open = isOpenNow(l.hours, undefined, holidays);
                return (
                  <li key={l.id}>
                    <Link href={href({ point: l.id })} scroll={false} aria-current={l.id === selected?.id ? "true" : undefined} className="point">
                      <span className="point-letter">{String.fromCharCode(65 + i)}</span>
                      <span className="point-text">
                        <strong>{l.name.split(",")[0]}</strong>
                        <span className="t-small t-muted">{l.kind === "shop" ? t.shop : l.address}</span>
                        <span className="t-small t-muted">{openLine(l.hours, lang, undefined, holidays)}</span>
                      </span>
                      <span className={`stock ${open ? "stock-success" : "stock-muted"}`}>{open ? t.openNow : t.closed}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="t-body2" style={{ padding: 16 }}>
              {t.noMatch} <Link href="/xpress">{t.showAll}</Link>
            </p>
          )}
        </div>

        <div className="xpress-map" role="group" aria-label={t.map(shown.length)}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 62 L100 38" className="road" />
            <path d="M48 0 L52 100" className="road" />
            <path d="M8 78 L80 96" className="road thin" />
            <path d="M70 0 L92 60" className="road thin" />
          </svg>
          {shown.map((l, i) => {
            const p = pos(l);
            const active = l.id === selected?.id;
            return (
              <Link key={l.id} href={href({ point: l.id })} scroll={false} className={`pin${active ? " is-active" : ""}${l.kind === "shop" ? " is-shop" : ""}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-label={l.name}>
                <Icon name={l.kind === "shop" ? "store" : "location-dot"} />
                <span className="visually-hidden">{String.fromCharCode(65 + i)}</span>
              </Link>
            );
          })}
          {selected ? (
            <div className={`pin-card${pos(selected).y < 45 ? " below" : ""}`} style={{ left: `${Math.min(78, Math.max(22, pos(selected).x))}%`, top: `${pos(selected).y}%` }}>
              <strong>{selected.name.split(",")[0]}</strong>
              <span className="t-small t-muted">{openLine(selected.hours, lang, undefined, holidays)}</span>
              <span className="action-row" style={{ marginTop: 8 }}>
                <Link href={`/checkout?point=${selected.id}`} className="btn btn-primary btn-sm">
                  {t.collectHere}
                </Link>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}`} className="text-link" rel="noopener">
                  {t.directions}
                </a>
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <section className="section banner" aria-labelledby="agent">
        <div>
          <p className="eyebrow">{t.agentEyebrow}</p>
          <h2 className="t-h2" id="agent">
            {t.agentTitle}
          </h2>
          <p className="t-body2" style={{ marginTop: 10, maxWidth: 560 }}>
            {t.agentText} <strong>{t.agentEarn}</strong>
            {t.agentPaid}
          </p>
        </div>
        <div className="action-row">
          <Link className="btn btn-outline" href="/xpress/apply">
            {t.apply}
          </Link>
          <a className="text-link" href={whatsappLink("Hello Deed, I'd like to become a Deed Xpress agent.")} rel="noopener">
            <Icon name="whatsapp" /> {t.talk}
          </a>
        </div>
      </section>
    </div>
  );
}
