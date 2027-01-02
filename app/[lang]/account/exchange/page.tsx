import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { ExchangeBuilder } from "@/components/exchange/ExchangeBuilder";
import { Icon } from "@/components/Icon";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { exchangeableDevices, exchangeOptions } from "@/lib/exchanges";
import { formatShortDate } from "@/lib/format";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Exchange a device",
    state: { requested: "Requested", approved: "Approved", completed: "Completed", declined: "Declined", cancelled: "Cancelled" } as Record<string, string>,
    heading: "Exchange",
    intro: "Swap a device bought from Deed for another, with the price difference settled in one place.",
    choose: "Choose a device to exchange",
    until: (n: string, d: string) => `Order ${n} · until ${d}`,
    exchange: "Exchange",
    devicesEmpty: "Devices you buy from Deed appear here. You can exchange one within {exchangeDays} days of receiving it, unmarked.",
    yours: "Your exchanges",
    forYour: (name: string) => `for your ${name}`,
    none: "No exchanges yet.",
  },
  sw: {
    title: "Badilisha kifaa",
    state: { requested: "Imeombwa", approved: "Imeidhinishwa", completed: "Imekamilika", declined: "Imekataliwa", cancelled: "Imesitishwa" } as Record<string, string>,
    heading: "Kubadilisha",
    intro: "Badilisha kifaa ulichonunua kutoka Deed kwa kingine, na tofauti ya bei ikimalizwa sehemu moja.",
    choose: "Chagua kifaa cha kubadilisha",
    until: (n: string, d: string) => `Oda ${n} · hadi ${d}`,
    exchange: "Badilisha",
    devicesEmpty: "Vifaa unavyonunua kutoka Deed vinaonekana hapa. Unaweza kubadilisha kimoja ndani ya siku {exchangeDays} tangu ukipokee, bila alama.",
    yours: "Ulivyobadilisha",
    forYour: (name: string) => `badala ya ${name} yako`,
    none: "Bado hujabadilisha chochote.",
  },
});
const TONE: Record<string, string> = { requested: "tone-info", approved: "tone-info", completed: "tone-success", declined: "tone-error", cancelled: "tone-muted" };

export async function generateMetadata({ params }: PageProps<"/[lang]/account/exchange">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Exchange a device (A3.12): pick the device, pick what you'd like instead, see the difference. */
export default async function ExchangePage({ params, searchParams }: PageProps<"/[lang]/account/exchange">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const date = (d: Date) => formatShortDate(d, lang);
  const { session, orderWhere } = await accountScope("/account/exchange");
  const itemId = (await searchParams).item;
  const [devices, mine] = await Promise.all([exchangeableDevices(orderWhere), db.exchangeRequest.findMany({ where: { customerId: session.customerId, order: orderWhere }, orderBy: { createdAt: "desc" } })]);
  const picked = typeof itemId === "string" ? devices.find((d) => d.item.id === itemId && d.eligibility.eligible) : undefined;

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/devices" />
      {picked && picked.eligibility.eligible ? (
        <div className="card" style={{ maxWidth: 640, padding: 24 }}>
          <h2 className="t-h2" style={{ marginBottom: 6 }}>
            {t.heading}
          </h2>
          <p className="t-small t-muted" style={{ marginBottom: 18 }}>
            {t.intro}
          </p>
          <ExchangeBuilder
            itemId={picked.item.id}
            oldName={picked.item.name}
            oldSpecs={[picked.item.keySpecs, picked.item.serialMasked ? `S/N ${picked.item.serialMasked}` : null].filter(Boolean).join(" · ")}
            paid={picked.item.unitPrice}
            until={date(picked.eligibility.until)}
            options={await exchangeOptions(picked.product, picked.item.erpProductId)}
            icon={<Icon name="laptop" />}
          />
        </div>
      ) : (
        <div className="account-lists">
          <section className="card account-list">
            <h2 className="t-h3" style={{ marginBottom: 8 }}>
              {t.choose}
            </h2>
            {devices.length ? (
              <ul>
                {devices.map((d) => (
                  <li key={d.item.id}>
                    <span>
                      <strong>{d.item.name}</strong>
                      <span className="t-small t-muted">{d.eligibility.eligible ? t.until(d.order.number, date(d.eligibility.until)) : translateMessage(d.eligibility.why, lang)}</span>
                    </span>
                    {d.eligibility.eligible ? (
                      <Link href={`/account/exchange?item=${d.item.id}`} className="btn btn-outline btn-sm">
                        {t.exchange}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-body2">{t.devicesEmpty}</p>
            )}
          </section>
          <section className="card account-list">
            <h2 className="t-h3" style={{ marginBottom: 8 }}>
              {t.yours}
            </h2>
            {mine.length ? (
              <ul>
                {mine.map((x) => (
                  <li key={x.id}>
                    <Link href={`/account/exchange/${x.id}`}>
                      <strong>
                        {x.number} · {x.newName.split(" · ")[0]}
                      </strong>
                      <span className="t-small t-muted">{t.forYour(x.oldName.split(" · ")[0] ?? "")}</span>
                    </Link>
                    <span className={`status-chip ${TONE[x.state] ?? "tone-muted"}`}>{t.state[x.state] ?? x.state}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon="arrow-right-arrow-left" compact>{t.none}</EmptyState>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
