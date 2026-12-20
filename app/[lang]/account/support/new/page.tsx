import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { NewTicketForm } from "@/components/support/SupportForms";
import { requirePhoneSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { TOPICS } from "@/lib/erp/support";
import { formatShortDate } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: { title: "New support request", back: "‹ All requests", heading: "How can we help?", verify: "Confirm a past order first, so we know this account is yours.", confirm: "Confirm a past order" },
  sw: { title: "Ombi jipya la msaada", back: "‹ Maombi yote", heading: "Tukusaidie vipi?", verify: "Thibitisha oda ya zamani kwanza, ili tujue akaunti hii ni yako.", confirm: "Thibitisha oda ya zamani" },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/support/new">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function NewSupportPage({ params, searchParams }: PageProps<"/[lang]/account/support/new">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const repair = (await searchParams).repair === "1";
  // Tickets need a verified phone. Collect it before the shopper writes the message.
  const here = repair ? "/account/support/new?repair=1" : "/account/support/new";
  const session = await requirePhoneSession(here);
  const c = session.customer;
  const orders = session.fullAccess
    ? await db.order.findMany({ where: { customerId: c.id, createdAt: { gte: new Date(Date.now() - 365 * 86_400_000) } }, include: { items: { take: 1 } }, orderBy: { createdAt: "desc" }, take: 15 })
    : [];
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/support" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <Link href="/account/support" className="back-link">
          {t.back}
        </Link>
        <h2 className="t-h2" style={{ margin: "6px 0 16px" }}>
          {t.heading}
        </h2>
        {repair ? <p className="notice notice-warning" role="status">
          {lang === "sw" ? "Mfumo wa kuweka nafasi haupatikani. Taja kifaa, tatizo na muda unaopendelea. Timu yetu itathibitisha muda baadaye." : "Online booking is unavailable. Tell us the device, the problem and your preferred time. The team will confirm your appointment separately."}
        </p> : null}
        {session.fullAccess ? (
          <NewTicketForm repair={repair} topics={TOPICS} orders={orders.map((o) => ({ number: o.number, label: `${o.number} · ${o.items[0]?.name.split(" · ")[0] ?? ""} · ${formatShortDate(o.createdAt, lang)}` }))} />
        ) : (
          <p className="notice notice-warning">
            {t.verify} <Link href={`/account/verify?next=${encodeURIComponent(here)}`}>{t.confirm}</Link>
          </p>
        )}
      </div>
    </div>
  );
}
