import { waitForConfirmation } from "@/lib/express";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PaymentStatus } from "@/components/checkout/PaymentStatus";
import { Icon } from "@/components/Icon";
import { requireSession } from "@/lib/auth/session";
import { orderAccess } from "@/lib/guest-checkout";
import { maskPhone } from "@/lib/auth/tokens";
import { maskEmail } from "@/lib/email";
import { db } from "@/lib/db";
import { getLocations, isMockMode } from "@/lib/erp/client";
import { mpesaPromptsOn } from "@/lib/erp/commerce";
import { paymentView } from "@/lib/orders";
import { pageMeta } from "@/lib/i18n";
import { getImageProps } from "@/lib/image";
import { formatWeekdayTime } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/checkout/status/[number]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.payment.metaTitle, ...pageMeta(lang, `/checkout/status/${(await params).number}`), robots: { index: false } };
}

export default async function PaymentPage({ params, searchParams }: PageProps<"/[lang]/checkout/status/[number]">) {
  const { lang, t } = await pageLang(params);
  const { number } = await params;
  const k = (await searchParams).k;
  // The signed-in owner, or the guest who placed it (this browser, or the link with its key).
  const access = (await orderAccess(number, typeof k === "string" ? k : null)) ?? { customerId: (await requireSession(`/checkout/status/${number}`)).customerId };
  const order = await db.order.findFirst({ where: { number, customerId: access.customerId }, include: { payments: { orderBy: { createdAt: "desc" } }, items: { orderBy: { id: "asc" } } } });
  if (!order) notFound();
  // Pay later: the partner's application and the deposit have their own page (A3.8).
  if (await db.financingApplication.findUnique({ where: { orderId: order.id }, select: { id: true } })) redirect(`/account/financing?order=${order.number}`);
  const pay = order.payments[0];
  const loc = order.collectionPointId ? (await getLocations().catch(() => [])).find((l) => l.id === order.collectionPointId) : undefined;
  const ready = order.readyAt ? formatWeekdayTime(order.readyAt, lang) : order.items.some(i => i.sellingMode === "NEW_VENDOR" || i.sellingMode === "VENDOR_REFURBISHED") ? waitForConfirmation(lang) : t.payment.collectToday;
  // The confirmation the store sends once the payment is booked (lib/orders.ts, sendPaymentConfirmation).
  const phone = maskPhone(order.contactPhone);
  const confirmLine = order.contactEmail ? t.payment.sentBoth.replace("{phone}", phone).replace("{email}", maskEmail(order.contactEmail)) : t.payment.sentSms.replace("{phone}", phone);
  const collectLine = order.fulfilment === "COLLECT" ? `${ready} · ${loc?.name ?? t.payment.collectionPoint}` : t.payment.deliveryLine;

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <PaymentStatus
        number={order.number}
        total={order.total}
        phoneMasked={maskPhone(pay?.phone ?? order.contactPhone)}
        holdStartedAt={order.createdAt.toISOString()}
        initial={{
          state: order.state,
          payment: paymentView(pay),
          holdExpiresAt: order.holdExpiresAt?.toISOString() ?? null,
        }}
        mpesaOn={mpesaPromptsOn()}
        mock={isMockMode() && process.env.SITE_ENV !== "production"}
        collectLine={collectLine}
        confirmLine={confirmLine}
        receiptHref={`/api/orders/${encodeURIComponent(order.number)}/receipt${typeof k === "string" ? `?k=${encodeURIComponent(k)}` : ""}`}
        // Through the image service: the ERP's photo address isn't one a shopper's browser loads directly.
        items={order.items.map((i) => ({ name: i.name, quantity: i.quantity, lineTotal: i.lineTotal, image: i.imageUrl ? getImageProps({ src: i.imageUrl, alt: "", width: 96, height: 96, sizes: "96px" }).props.src : null }))}
        retryHref={order.priceValidUntil ? `/orders/${order.number}/pay` : "/checkout"}
        t={t.payment}
        icons={{ check: <Icon name="check" />, xmark: <Icon name="xmark" />, clock: <Icon name="clock" />, shield: <Icon name="shield-halved" />, card: <Icon name="credit-card" />, download: <Icon name="download" /> }}
      />
    </div>
  );
}
