import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { requirePhoneSession } from "@/lib/auth/session";
import { listRepairs, needsAttention, isOpen, type Repair, type RepairState } from "@/lib/erp/repairs";
import { formatShortDate, KES_NUMBER } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Repairs",
    attention: "Needs your attention",
    quoteReady: (device: string, kes: string) => `${device} · quote ready, KES ${kes}`,
    readyToCollect: (device: string) => `${device} · ready to collect`,
    repair: (n: string) => `Repair ${n}`,
    approve: "Review and approve ↗",
    view: "View ↗",
    inProgress: "In progress",
    past: "Past repairs",
    none: "No repairs yet. Book one and we'll diagnose it, quote in writing, and start only when you approve.",
    book: "Book a repair ↗",
    erpNote: "↗ opens a Deed page in the ERP. You stay signed in.",
    verify: "Confirm a past order to see repairs booked with this number.",
    confirm: "Confirm a past order",
    unavailable: "We can't load your repairs right now. Try again shortly, or call us.",
    states: { booked: "Booked", diagnosing: "Being diagnosed", quote_ready: "Quote ready", approved: "Approved", in_repair: "Being repaired", ready: "Ready to collect", collected: "Collected", declined: "Quote declined", cancelled: "Cancelled" } as Record<RepairState, string>,
  },
  sw: {
    title: "Matengenezo",
    attention: "Yanahitaji hatua yako",
    quoteReady: (device: string, kes: string) => `${device} · bei iko tayari, KES ${kes}`,
    readyToCollect: (device: string) => `${device} · iko tayari kuchukuliwa`,
    repair: (n: string) => `Matengenezo ${n}`,
    approve: "Kagua na uidhinishe ↗",
    view: "Angalia ↗",
    inProgress: "Yanaendelea",
    past: "Matengenezo ya zamani",
    none: "Bado huna matengenezo. Weka miadi nasi tutachunguza, tukupe bei kwa maandishi, na tuanze tu ukiidhinisha.",
    book: "Weka miadi ya matengenezo ↗",
    erpNote: "↗ inafungua ukurasa wa Deed kwenye ERP. Unabaki umeingia.",
    verify: "Thibitisha oda ya zamani ili kuona matengenezo yaliyowekwa kwa namba hii.",
    confirm: "Thibitisha oda ya zamani",
    unavailable: "Hatuwezi kupakia matengenezo yako kwa sasa. Jaribu tena baada ya muda mfupi, au utupigie simu.",
    states: { booked: "Imewekwa", diagnosing: "Inachunguzwa", quote_ready: "Bei iko tayari", approved: "Imeidhinishwa", in_repair: "Inatengenezwa", ready: "Iko tayari kuchukuliwa", collected: "Imechukuliwa", declined: "Bei imekataliwa", cancelled: "Imesitishwa" } as Record<RepairState, string>,
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/repairs">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

const open = (r: Repair) => `/api/portal?to=repair&ref=${encodeURIComponent(r.number)}`;

/**
 * Repairs (A3.9): read live from the ERP, never stored here. A repair that
 * needs the customer (a quote to approve, a device to collect) leads; each
 * opens the ERP repair page through a signed link.
 */
export default async function RepairsAccountPage({ params }: PageProps<"/[lang]/account/repairs">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await requirePhoneSession("/account/repairs");
  const c = session.customer;
  // §9: on a possibly recycled number, the ERP's repairs for it may be someone else's.
  const repairs = session.fullAccess ? await listRepairs(c.phone).catch(() => null) : [];
  const attention = repairs?.filter(needsAttention) ?? [];
  const progress = repairs?.filter((r) => isOpen(r) && !needsAttention(r)) ?? [];
  const past = repairs?.filter((r) => !isOpen(r)) ?? [];
  const row = (r: Repair) => (
    <li key={r.number}>
      <a href={open(r)}>
        <strong>{r.device}</strong>
        <span className="t-small t-muted">
          {t.repair(r.number)} · {formatShortDate(r.updatedAt, lang)}
        </span>
      </a>
      <span className={`status-chip ${r.state === "collected" ? "tone-success" : r.state === "declined" || r.state === "cancelled" ? "tone-muted" : "tone-info"}`}>{t.states[r.state]}</span>
    </li>
  );
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/repairs" />
      {!session.fullAccess ? (
        <p className="notice notice-warning" style={{ marginBottom: 16 }}>
          {t.verify} <Link href="/account/verify?next=/account/repairs">{t.confirm}</Link>
        </p>
      ) : null}
      <div className="section-head" style={{ marginBottom: 12 }}>
        <h2 className="t-h2">{attention.length ? t.attention : t.title}</h2>
        <a href="/api/portal?to=repair_new&back=/account/repairs" className="btn btn-secondary">
          {t.book}
        </a>
      </div>
      {repairs === null ? <p className="notice notice-warning">{t.unavailable}</p> : null}
      {attention.length ? (
        <ul className="attention-list">
          {attention.map((r) => (
            <li key={r.number} className="card attention-card">
              <span>
                <strong>{r.state === "quote_ready" && r.quote ? t.quoteReady(r.device, KES_NUMBER.format(r.quote)) : t.readyToCollect(r.device)}</strong>
                <span className="t-small t-muted">{t.repair(r.number)}</span>
              </span>
              <a href={open(r)} className="btn btn-secondary">
                {r.state === "quote_ready" ? t.approve : t.view}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {repairs && !repairs.length ? <EmptyState icon="screwdriver-wrench">{t.none}</EmptyState> : null}
      <div className="account-lists" style={{ marginTop: 16 }}>
        {progress.length ? (
          <section className="card account-list">
            <h3 className="t-h3">{t.inProgress}</h3>
            <ul>{progress.map(row)}</ul>
          </section>
        ) : null}
        {past.length ? (
          <section className="card account-list">
            <h3 className="t-h3">{t.past}</h3>
            <ul>{past.map(row)}</ul>
          </section>
        ) : null}
      </div>
      <p className="t-small t-muted" style={{ marginTop: 12 }}>
        {t.erpNote}
      </p>
    </div>
  );
}
