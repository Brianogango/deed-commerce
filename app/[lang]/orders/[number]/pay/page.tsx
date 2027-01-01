import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { notFound, redirect } from "next/navigation";

import { Icon } from "@/components/Icon";
import { ProductCard } from "@/components/ProductCard";
import { CancelReservationButton, MockVendor, PayByCardButton, PayConfirmedButton } from "@/components/vendor/ConfirmedPay";
import { accountScope } from "@/lib/account";
import { availability } from "@/lib/catalog";
import { db } from "@/lib/db";
import { getProduct, getProducts, isMockMode } from "@/lib/erp/client";
import { mpesaPromptsOn } from "@/lib/erp/commerce";
import { formatKes } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Your reservation",
    expired: "The confirmed price has expired",
    gone: (name: string) => `Sorry — our partner no longer has the ${name}.`,
    nothingCharged: "Nothing was charged.",
    instead: " Here's what we have in stock instead.",
    confirm: "Confirm availability",
    checking: "Reserved. We're checking.",
    order: (n: string) => ` · order ${n}`,
    noPayment: "No payment now. We check with our partner within",
    hours: "4 working hours",
    sms: "and send you a payment request by SMS.",
    available: (name: string) => `Good news: your ${name} is available.`,
    delivery: "Delivery",
    collection: "Collection",
    free: "Free",
    total: "Total",
    payBy: (when: string) => `Pay by ${when} to keep this price.`,
    payMpesa: (a: string) => `Pay ${a} by M-Pesa`,
    payOnline: (a: string) => `Pay ${a} by M-Pesa or card`,
    questions: "Questions?",
    contact: "Contact us",
  },
  sw: {
    title: "Bidhaa uliyoweka",
    expired: "Bei iliyothibitishwa imeisha muda",
    gone: (name: string) => `Samahani — mshirika wetu hana tena ${name}.`,
    nothingCharged: "Hujatozwa chochote.",
    instead: " Hivi ndivyo tulivyo navyo stoo badala yake.",
    confirm: "Inathibitishwa kama ipo",
    checking: "Imewekwa. Tunathibitisha.",
    order: (n: string) => ` · oda ${n}`,
    noPayment: "Hakuna malipo sasa. Tunathibitisha na mshirika wetu ndani ya",
    hours: "saa 4 za kazi",
    sms: "na kukutumia ombi la malipo kwa SMS.",
    available: (name: string) => `Habari njema: ${name} yako inapatikana.`,
    delivery: "Kuletewa",
    collection: "Kuchukua",
    free: "Bure",
    total: "Jumla",
    payBy: (when: string) => `Lipa kabla ya ${when} ili kubaki na bei hii.`,
    payMpesa: (a: string) => `Lipa ${a} kwa M-Pesa`,
    payOnline: (a: string) => `Lipa ${a} kwa M-Pesa au kadi`,
    questions: "Maswali?",
    contact: "Wasiliana nasi",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/orders/[number]/pay">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Confirm-then-pay (A2.8): reserve, then pay when Deed confirms. Nothing is
 * charged until then, and the confirmed price holds only until the request expires.
 */
export default async function ConfirmThenPayPage({ params }: PageProps<"/[lang]/orders/[number]/pay">) {
  const { number } = await params;
  const { lang } = await pageLang(params);
  const t = T[lang];
  const when = (d: Date) => d.toLocaleString(lang === "sw" ? "sw-KE" : "en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
  const { orderWhere } = await accountScope(`/orders/${number}/pay`);
  const order = await db.order.findFirst({ where: { ...orderWhere, number }, include: { items: true, payments: { where: { status: "PENDING" } }, financing: { select: { id: true } } } });
  if (!order) notFound();
  if (order.financing) redirect(`/account/financing?order=${number}`);
  if (order.payments.length && order.state === "AWAITING_PAYMENT") redirect(`/checkout/status/${number}`);
  if (!["AWAITING_VENDOR_CONFIRMATION", "AWAITING_PAYMENT", "UNAVAILABLE"].includes(order.state)) redirect(`/orders/${number}`);
  const item = order.items[0]!;
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  const expired = order.state === "AWAITING_PAYMENT" && order.priceValidUntil && order.priceValidUntil.getTime() < Date.now();

  if (order.state === "UNAVAILABLE" || expired) {
    const original = await getProduct(item.erpProductId).catch(() => null);
    const similar = (await getProducts()).filter((p) => p.id !== item.erpProductId && p.categorySlug === original?.categorySlug && availability(p).orderable).slice(0, 2);
    return (
      <div className="container" style={{ maxWidth: 640 }}>
        <h1 className="t-h1" style={{ margin: "16px 0 8px" }}>
          {expired ? t.expired : t.gone(item.name.split(" — ")[0] ?? "")}
        </h1>
        <p className="t-body2">
          {t.nothingCharged}
          {similar.length ? t.instead : ""}
        </p>
        {similar.length ? (
          <div className="product-grid" style={{ margin: "18px 0" }}>
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : null}
        <CancelReservationButton number={number} />
      </div>
    );
  }

  if (order.state === "AWAITING_VENDOR_CONFIRMATION") {
    return (
      <div className="container" style={{ maxWidth: 640 }}>
        <span className="status-chip tone-warning" style={{ marginTop: 16 }}>
          {t.confirm}
        </span>
        <h1 className="t-h1" style={{ margin: "10px 0 8px" }}>
          {t.checking}
        </h1>
        <div className="card reserve-item">
          <span className="mini-well" style={{ display: "grid", placeItems: "center" }}>
            <Icon name="box-open" />
          </span>
          <span>
            <strong>{item.name}</strong>
            <span className="t-small t-muted">
              {formatKes(item.unitPrice)}
              {item.quantity > 1 ? ` × ${item.quantity}` : ""}
              {t.order(order.number)}
            </span>
          </span>
        </div>
        <p className="t-body2">
          {t.noPayment} <strong>{t.hours}</strong> {t.sms}
        </p>
        <CancelReservationButton number={number} />
        {mock ? <MockVendor number={number} /> : null}
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <h1 className="t-h1" style={{ margin: "16px 0 12px" }}>
        {t.available(item.name.split(" — ")[0] ?? "")}
      </h1>
      <div className="card reserve-item">
        <span className="mini-well" style={{ display: "grid", placeItems: "center" }}>
          <Icon name="box-open" />
        </span>
        <span>
          <strong>{item.name}</strong>
          <span className="t-small t-muted">{formatKes(item.unitPrice)}</span>
        </span>
      </div>
      <dl className="outcome-rows card" style={{ margin: "14px 0" }}>
        <div>
          <dt>{order.fulfilment === "DELIVERY" ? t.delivery : t.collection}</dt>
          <dd>{order.deliveryFee ? formatKes(order.deliveryFee) : t.free}</dd>
        </div>
        <div>
          <dt>{t.total}</dt>
          <dd>{formatKes(order.total)}</dd>
        </div>
      </dl>
      {order.priceValidUntil ? (
        <p className="notice notice-warning">
          <Icon name="shield-halved" />
          <span>{t.payBy(when(order.priceValidUntil))}</span>
        </p>
      ) : null}
      <div style={{ marginTop: 16 }}>
        {mpesaPromptsOn() ? <PayConfirmedButton number={number} label={t.payMpesa(formatKes(order.total))} /> : null}
        <PayByCardButton number={number} label={mpesaPromptsOn() ? undefined : t.payOnline(formatKes(order.total))} />
      </div>
      <p style={{ marginTop: 10 }}>
        <CancelReservationButton number={number} />
      </p>
      <p className="t-small t-muted">
        {t.questions} <Link href="/help#contact">{t.contact}</Link>.
      </p>
    </div>
  );
}
