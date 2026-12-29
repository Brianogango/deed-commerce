import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { Icon } from "@/components/Icon";
import { StatusChip } from "@/components/StatusChip";
import { accountScope, ownedDevices, ownedItems } from "@/lib/account";
import { db } from "@/lib/db";
import { getLocations } from "@/lib/erp/client";
import { listRepairs, needsAttention } from "@/lib/erp/repairs";
import { formatKes, formatLongDate, formatShortDate, formatWeekdayTime } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { IN_PROGRESS } from "@/lib/order-view";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "My account",
    addPhone: "Add your phone number",
    addPhoneWhy: "For M-Pesa payments, Lipa Pole Pole and SMS updates on your orders. It's optional: you can also give one at checkout.",
    addPhoneGo: "Add phone number ›",
    partial: "We're showing only what you've done since signing in.",
    confirm: "Confirm a past order",
    partialEnd: "to see your full history.",
    happening: "Happening now",
    repairQuote: (device: string, kes: string) => `${device}: repair quote ready, ${kes}`,
    repairReady: (device: string) => `${device} is repaired and ready to collect`,
    repairRef: (n: string) => `Repair ${n}`,
    approveQuote: "Review and approve ↗",
    viewRepair: "View ↗",
    readyAt: (item: string, point: string) => `${item} is ready at ${point}`,
    yourPoint: "your collection point",
    finishPaying: (n: string) => `Finish paying for order ${n}`,
    order: (n: string, item: string) => `Order ${n}: ${item}`,
    heldUntil: (when: string) => `Held until ${when} · show this code when you collect`,
    showPass: "Show my pass",
    payNow: "Pay now",
    track: "Track order",
    warranty: "Warranty",
    covered: (n: number) => (n === 1 ? "item covered" : "items covered"),
    nextEnds: (n: number, d: string) => `${n === 1 ? "item covered · ends" : "items covered · next ends"} ${d}`,
    starting: (n: number) => ` · ${n} starting when collected`,
    checkCoverage: "Check coverage ›",
    orders: "Orders",
    inProgress: "in progress",
    allOrders: "All orders ›",
    help: "Help",
    returnsRepairs: "Returns and repairs",
    returnsText: "Return an item in under a minute, or book a repair for a device.",
    returns: "Returns ›",
    recent: "Recent orders",
    noOrders: "No orders yet.",
    findLaptop: "Find a tested laptop ›",
    myDevices: "My devices",
    allDevices: "All devices ›",
    warrantyTo: (d: string) => `Warranty to ${d}`,
    startsCollected: "Warranty starts when collected",
    noWarranty: "No warranty",
    devicesEmpty: "Devices you buy from Deed appear here with their warranty.",
  },
  sw: {
    title: "Akaunti yangu",
    addPhone: "Ongeza namba yako ya simu",
    addPhoneWhy: "Kwa malipo ya M-Pesa, Lipa Pole Pole na taarifa za SMS kuhusu oda zako. Si lazima: unaweza pia kuiweka wakati wa kulipa.",
    addPhoneGo: "Ongeza namba ya simu ›",
    partial: "Tunaonyesha tu ulichofanya tangu uingie.",
    confirm: "Thibitisha oda ya zamani",
    partialEnd: "ili kuona historia yako yote.",
    happening: "Kinachoendelea sasa",
    repairQuote: (device: string, kes: string) => `${device}: bei ya matengenezo iko tayari, ${kes}`,
    repairReady: (device: string) => `${device} imetengenezwa na iko tayari kuchukuliwa`,
    repairRef: (n: string) => `Matengenezo ${n}`,
    approveQuote: "Kagua na uidhinishe ↗",
    viewRepair: "Angalia ↗",
    readyAt: (item: string, point: string) => `${item} iko tayari ${point}`,
    yourPoint: "kwenye kituo chako cha kuchukua",
    finishPaying: (n: string) => `Maliza kulipia oda ${n}`,
    order: (n: string, item: string) => `Oda ${n}: ${item}`,
    heldUntil: (when: string) => `Imewekwa hadi ${when} · onyesha namba hii unapochukua`,
    showPass: "Onyesha pasi yangu",
    payNow: "Lipa sasa",
    track: "Fuatilia oda",
    warranty: "Dhamana",
    covered: (n: number) => (n === 1 ? "bidhaa yenye dhamana" : "bidhaa zenye dhamana"),
    nextEnds: (n: number, d: string) => (n === 1 ? `bidhaa yenye dhamana · inaisha ${d}` : `bidhaa zenye dhamana · inayofuata inaisha ${d}`),
    starting: (n: number) => ` · ${n} zitaanza ukichukua`,
    checkCoverage: "Angalia dhamana ›",
    orders: "Oda",
    inProgress: "zinaendelea",
    allOrders: "Oda zote ›",
    help: "Msaada",
    returnsRepairs: "Kurudisha na matengenezo",
    returnsText: "Rudisha bidhaa chini ya dakika moja, au weka miadi ya kutengeneza kifaa.",
    returns: "Kurudisha ›",
    recent: "Oda za karibuni",
    noOrders: "Bado huna oda.",
    findLaptop: "Tafuta laptop iliyopimwa ›",
    myDevices: "Vifaa vyangu",
    allDevices: "Vifaa vyote ›",
    warrantyTo: (d: string) => `Dhamana hadi ${d}`,
    startsCollected: "Dhamana inaanza ukichukua",
    noWarranty: "Hakuna dhamana",
    devicesEmpty: "Vifaa unavyonunua kutoka Deed vinaonekana hapa pamoja na dhamana yake.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Account overview (A3.1): lead with the one thing the customer must do next,
 * then everything else that is waiting on them.
 */
export default async function AccountPage({ params }: PageProps<"/[lang]/account">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { session, orderWhere } = await accountScope("/account");
  const c = session.customer;
  const orders = await db.order.findMany({
    where: { ...orderWhere, state: { notIn: ["CANCELLED"] } },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { items: true },
  });
  // Whatever needs the customer first (A3.1): a pass to show, then a repair quote to approve, then other orders.
  const repair = session.fullAccess && c.phone ? (await listRepairs(c.phone).catch(() => [])).find(needsAttention) : undefined;
  const ready = orders.find((o) => o.state === "READY_TO_COLLECT");
  const now = ready ?? (repair ? undefined : orders.find((o) => IN_PROGRESS.includes(o.state) && o.state !== "AWAITING_PAYMENT") ?? orders.find((o) => o.state === "AWAITING_PAYMENT" && o.holdExpiresAt && o.holdExpiresAt.getTime() > Date.now()));
  const locations = await getLocations().catch(() => []);
  const pointOf = (id: string | null) => locations.find((l) => l.id === id)?.name.split(",")[0];
  // The warranty tile counts everything with cover (cables too); "My devices" lists devices only.
  const [warranted, devices] = await Promise.all([ownedItems(orderWhere).then((all) => all.filter((o) => o.item.sellingMode === "DEED_RENEWED" || o.item.warrantyMonths > 0)), ownedDevices(orderWhere)]);
  const covered = warranted.filter((d) => d.warranty.status === "active");
  const pending = warranted.filter((d) => d.warranty.status === "pending").length;
  const nextEnd = covered.map((d) => d.warranty.endsAt!).sort((a, b) => a.getTime() - b.getTime())[0];

  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account" />
      {!session.fullAccess ? (
        <p className="notice notice-warning" style={{ marginBottom: 20 }}>
          {t.partial} <Link href="/account/verify">{t.confirm}</Link> {t.partialEnd}
        </p>
      ) : null}

      {!c.phone ? (
        <div className="notice notice-info add-phone-note" style={{ marginBottom: 20 }}>
          <strong>{t.addPhone}</strong> {t.addPhoneWhy}{" "}
          <Link href="/account/security/phone?next=/account">{t.addPhoneGo}</Link>
        </div>
      ) : null}

      {now ? (
        <Link href={now.state === "AWAITING_PAYMENT" ? `/checkout/status/${now.number}` : `/orders/${now.number}`} className="happening card">
          {now.collectionCode ? <span className="happening-code">{now.collectionCode}</span> : <span className="happening-icon"><Icon name={now.state === "AWAITING_PAYMENT" ? "mobile-screen-button" : "truck-fast"} /></span>}
          <span className="happening-text">
            <span className="eyebrow">{t.happening}</span>
            <strong>
              {now.state === "READY_TO_COLLECT"
                ? t.readyAt(now.items[0]?.name.split(" · ")[0] ?? "", pointOf(now.collectionPointId) ?? t.yourPoint)
                : now.state === "AWAITING_PAYMENT"
                  ? t.finishPaying(now.number)
                  : t.order(now.number, now.items[0]?.name.split(" · ")[0] ?? "")}
            </strong>
            <span className="t-small t-muted">
              {now.state === "READY_TO_COLLECT" && now.collectBy ? t.heldUntil(formatWeekdayTime(now.collectBy, lang)) : <StatusChip state={now.state} />}
            </span>
          </span>
          <span className="btn btn-secondary">{now.state === "READY_TO_COLLECT" ? t.showPass : now.state === "AWAITING_PAYMENT" ? t.payNow : t.track}</span>
        </Link>
      ) : repair ? (
        <a href={`/api/portal?to=repair&ref=${encodeURIComponent(repair.number)}`} className="happening card">
          <span className="happening-icon">
            <Icon name="screwdriver-wrench" />
          </span>
          <span className="happening-text">
            <span className="eyebrow">{t.happening}</span>
            <strong>{repair.state === "quote_ready" && repair.quote ? t.repairQuote(repair.device, formatKes(repair.quote)) : t.repairReady(repair.device)}</strong>
            <span className="t-small t-muted">{t.repairRef(repair.number)}</span>
          </span>
          <span className="btn btn-secondary">{repair.state === "quote_ready" ? t.approveQuote : t.viewRepair}</span>
        </a>
      ) : null}

      <div className="account-cards">
        <div className="card account-card">
          <p className="eyebrow card-eyebrow">
            {t.warranty} <Icon name="shield-halved" />
          </p>
          <p className="account-big">{covered.length}</p>
          <p className="t-small t-body2">
            {covered.length ? t.nextEnds(covered.length, formatLongDate(nextEnd!, lang)) : t.covered(0)}
            {pending ? t.starting(pending) : ""}
          </p>
          <Link href="/account/warranty" className="text-link">
            {t.checkCoverage}
          </Link>
        </div>
        <div className="card account-card">
          <p className="eyebrow card-eyebrow">
            {t.orders} <Icon name="box-open" />
          </p>
          <p className="account-big">{orders.filter((o) => IN_PROGRESS.includes(o.state)).length}</p>
          <p className="t-small t-body2">{t.inProgress}</p>
          <Link href="/account/orders" className="text-link">
            {t.allOrders}
          </Link>
        </div>
        <div className="card account-card">
          <p className="eyebrow card-eyebrow">
            {t.help} <Icon name="headset" />
          </p>
          <p className="account-big" style={{ fontSize: 22 }}>
            {t.returnsRepairs}
          </p>
          <p className="t-small t-body2">{t.returnsText}</p>
          <Link href="/account/returns" className="text-link">
            {t.returns}
          </Link>
        </div>
      </div>

      <div className="account-lists">
        <section className="card account-list">
          <div className="section-head" style={{ marginBottom: 8 }}>
            <h2 className="t-h3">{t.recent}</h2>
            <Link href="/account/orders" className="text-link">
              {t.allOrders}
            </Link>
          </div>
          {orders.length ? (
            <ul>
              {orders.slice(0, 4).map((o) => (
                <li key={o.id}>
                  <Link href={o.state === "AWAITING_PAYMENT" ? `/checkout/status/${o.number}` : `/orders/${o.number}`}>
                    <strong>
                      {o.items[0]?.name}
                      {o.items.length > 1 ? ` +${o.items.length - 1}` : ""}
                    </strong>
                    <span className="t-small t-muted">
                      {o.number} · {formatShortDate(o.createdAt, lang)} · {formatKes(o.total)}
                    </span>
                  </Link>
                  <StatusChip state={o.state} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="box-open" compact action={{ href: "/c/laptops", label: t.findLaptop.replace(/\s*›$/, "") }}>
              {t.noOrders}
            </EmptyState>
          )}
        </section>
        <section className="card account-list">
          <div className="section-head" style={{ marginBottom: 8 }}>
            <h2 className="t-h3">{t.myDevices}</h2>
            <Link href="/account/devices" className="text-link">
              {t.allDevices}
            </Link>
          </div>
          {devices.length ? (
            <ul>
              {devices.slice(0, 4).map((d) => (
                <li key={d.item.id}>
                  <Link href={`/account/devices?id=${d.item.id}`}>
                    <strong>{d.item.name.split(" · ")[0]}</strong>
                    <span className="t-small t-muted">
                      {d.warranty.endsAt ? t.warrantyTo(formatLongDate(d.warranty.endsAt, lang)) : d.warranty.status === "pending" ? t.startsCollected : t.noWarranty}
                      {d.item.serialMasked ? ` · S/N ${d.item.serialMasked}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="laptop" compact>{t.devicesEmpty}</EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
