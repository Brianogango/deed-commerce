import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { getLocations } from "@/lib/erp/client";
import type { Location } from "@/lib/erp/types";
import { isOpenNow, opensLate, opensSunday, todayLine } from "@/lib/hours";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Deed Xpress: collect near you",
  description: "Collect your Deed order at a Deed Xpress point near you, or become a Deed Xpress agent: KES 100 per collection plus 1.5% of each sale.",
  alternates: { canonical: "/xpress" },
};

const FILTERS = { now: "Open now", late: "Open late", sunday: "Sundays" } as const;
type Filter = keyof typeof FILTERS;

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
export default async function XpressPage({ searchParams }: PageProps<"/[lang]/xpress">) {
  const sp = await searchParams;
  const filter = typeof sp.open === "string" && sp.open in FILTERS ? (sp.open as Filter) : undefined;
  const all = await getLocations().catch(() => [] as Location[]);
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
        <h1 className="t-display xpress-title">Collect near you.</h1>
        <p className="t-body2">
          {all.length} {all.length === 1 ? "point" : "points"} in {towns.join(", ")} hold your order until you come.
        </p>
      </header>

      <div className="xpress">
        <div className="card xpress-list">
          <nav className="chips" aria-label="Filter" style={{ padding: "14px 14px 8px" }}>
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <Link key={f} href={href({ open: filter === f ? undefined : f, point: undefined })} className={`chip chip-sm${filter === f ? " is-selected" : ""}`} aria-pressed={filter === f} scroll={false}>
                {FILTERS[f]}
              </Link>
            ))}
          </nav>
          {shown.length ? (
            <ul>
              {shown.map((l, i) => {
                const open = isOpenNow(l.hours);
                return (
                  <li key={l.id}>
                    <Link href={href({ point: l.id })} scroll={false} aria-current={l.id === selected?.id ? "true" : undefined} className="point">
                      <span className="point-letter">{String.fromCharCode(65 + i)}</span>
                      <span className="point-text">
                        <strong>{l.name.split(",")[0]}</strong>
                        <span className="t-small t-muted">{l.kind === "shop" ? "Deed shop · repairs on site" : l.address}</span>
                        <span className="t-small t-muted">{todayLine(l.hours)}</span>
                      </span>
                      <span className={`stock ${open ? "stock-success" : "stock-muted"}`}>{open ? "Open now" : "Closed"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="t-body2" style={{ padding: 16 }}>
              No points match that right now. <Link href="/xpress">Show all</Link>
            </p>
          )}
        </div>

        <div className="xpress-map" role="img" aria-label={`Map of ${shown.length} collection points`}>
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
              <span className="t-small t-muted">{todayLine(selected.hours)}</span>
              <span className="action-row" style={{ marginTop: 8 }}>
                <Link href={`/checkout?point=${selected.id}`} className="btn btn-primary btn-sm">
                  Collect here
                </Link>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}`} className="text-link" rel="noopener">
                  Directions ›
                </a>
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <section className="section banner" aria-labelledby="agent">
        <div>
          <p className="eyebrow">Become a Deed Xpress agent</p>
          <h2 className="t-h2" id="agent">
            Earn from your shop.
          </h2>
          <p className="t-body2" style={{ marginTop: 10, maxWidth: 560 }}>
            Hold Deed parcels for customers and sell from the Deed catalogue. You earn <strong>KES 100 per collection plus 1.5% of each sale</strong>, paid to your verified M-Pesa number after the return window closes. You never handle Deed&apos;s money.
          </p>
        </div>
        <a className="btn btn-secondary" href={whatsappLink("Hello Deed, I'd like to become a Deed Xpress agent.")} rel="noopener">
          <Icon name="whatsapp" /> Talk to us about joining
        </a>
      </section>
    </div>
  );
}
