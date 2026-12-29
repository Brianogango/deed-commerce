import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { ProductImage } from "@/components/ProductImage";
import { WarrantyChip } from "@/components/WarrantyChip";
import { accountScope, ownedDevices } from "@/lib/account";
import { getProduct } from "@/lib/erp/client";
import { exchangeableDevices } from "@/lib/exchanges";
import { findModel, listModels } from "@/lib/erp/parts";
import { formatLongDate } from "@/lib/format";
import { translateMessage } from "@/lib/i18n/messages";
import { STATE_LABEL, STATE_LABEL_SW } from "@/lib/order-view";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "My devices",
    empty: "Devices you buy from Deed appear here with their serial and warranty.",
    shop: "Shop laptops",
    warrantyDays: (n: number) => `warranty ${n} days`,
    bought: (d: string, n: string) => `Bought ${d} · online, order ${n}`,
    serial: "Serial",
    warranty: "Warranty",
    repair: "Book a repair ↗",
    upgrade: "Upgrade memory ›",
    exchange: "Exchange it ›",
    return: "Return it ›",
  },
  sw: {
    title: "Vifaa vyangu",
    empty: "Vifaa unavyonunua kutoka Deed vinaonekana hapa pamoja na namba ya siri na dhamana yake.",
    shop: "Nunua laptop",
    warrantyDays: (n: number) => `dhamana siku ${n}`,
    bought: (d: string, n: string) => `Ilinunuliwa ${d} · mtandaoni, oda ${n}`,
    serial: "Namba ya siri",
    warranty: "Dhamana",
    repair: "Weka miadi ya matengenezo ↗",
    upgrade: "Ongeza memory ›",
    exchange: "Ibadilishe ›",
    return: "Irudishe ›",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/devices">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Devices (A3.4): every device the customer owns from Deed, and what they can
 * do with it. Actions pre-fill the repair and warranty pages.
 */
export default async function DevicesPage({ params, searchParams }: PageProps<"/[lang]/account/devices">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { session, orderWhere } = await accountScope("/account/devices");
  const owned = await ownedDevices(orderWhere);
  const raw = (await searchParams).id;
  const selected = owned.find((o) => o.item.id === raw) ?? owned[0];
  const exchangeable = selected ? Boolean((await exchangeableDevices(orderWhere)).find((d) => d.item.id === selected.item.id)?.eligibility.eligible) : false;
  const product = selected ? await getProduct(selected.item.erpProductId).catch(() => null) : null;
  // The parts finder, already set to this laptop's model when the parts rules know it (A1.13).
  const partsModel = selected ? findModel(await listModels().catch(() => []), selected.item.name.split(" · ")[0] ?? "")?.slug : undefined;

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/devices" />
      <h2 className="t-h2" style={{ marginBottom: 16 }}>
        {t.title}
      </h2>
      {!owned.length ? (
        <div className="state">
          <div className="state-mark">
            <Icon name="laptop" />
          </div>
          <p>{t.empty}</p>
          <Link href="/c/laptops" className="btn btn-secondary">
            {t.shop}
          </Link>
        </div>
      ) : (
        <div className="devices">
          <ul className="card device-list">
            {owned.map((o) => (
              <li key={o.item.id}>
                <Link href={`/account/devices?id=${o.item.id}`} scroll={false} aria-current={o.item.id === selected?.item.id ? "true" : undefined}>
                  <strong>{o.item.name.split(" · ")[0]}</strong>
                  <span className="t-small t-muted">
                    {o.item.serialMasked ? `S/N ${o.item.serialMasked} · ` : ""}
                    {o.warranty.status === "active" ? t.warrantyDays(o.warranty.daysLeft ?? 0) : o.warranty.status === "pending" ? (lang === "sw" ? STATE_LABEL_SW : STATE_LABEL)[o.order.state] : translateMessage(o.warranty.cover, lang)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {selected ? (
            <div className="card device-detail">
              <div className="device-top">
                <span className="device-well">{product ? <ProductImage product={product} sizes="120px" /> : <Icon name="laptop" />}</span>
                <div>
                  <h3 className="t-h3">{selected.item.name.split(" · ")[0]}</h3>
                  <p className="t-small t-muted">
                    {t.bought(formatLongDate(selected.order.paidAt!, lang), selected.order.number)}
                    {selected.item.name.includes("Grade") ? ` · ${translateMessage(selected.item.name.split(" · ")[1], lang)}` : ""}
                  </p>
                </div>
              </div>
              <dl className="specs-table" style={{ gridTemplateColumns: "1fr" }}>
                {(product?.specs ?? []).slice(0, 3).map((s) => (
                  <div key={s.label}>
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
                {selected.item.serialMasked ? (
                  <div>
                    <dt>{t.serial}</dt>
                    <dd>{selected.item.serialMasked}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>{t.warranty}</dt>
                  <dd>
                    <WarrantyChip w={selected.warranty} />
                  </dd>
                </div>
              </dl>
              <div className="action-row">
                <a className="btn btn-secondary" href={`/api/portal?to=repair_new&serial=${encodeURIComponent(selected.item.erpUnitId ?? selected.item.erpProductId)}&back=/account/devices`}>
                  {t.repair}
                </a>
                {selected.item.sellingMode === "DEED_RENEWED" ? (
                  <Link href={`/parts?${new URLSearchParams(partsModel ? { model: partsModel, type: "memory" } : { type: "memory" })}`} className="text-link">
                    {t.upgrade}
                  </Link>
                ) : null}
                {exchangeable ? (
                  <Link href={`/account/exchange?item=${selected.item.id}`} className="text-link">
                    {t.exchange}
                  </Link>
                ) : null}
                <Link href={`/account/returns/new?order=${selected.order.number}`} className="text-link">
                  {t.return}
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
