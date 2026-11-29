import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PaymentStatus } from "@/components/checkout/PaymentStatus";
import { Icon } from "@/components/Icon";
import { requireSession } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { getLocations, isMockMode } from "@/lib/erp/client";
import { maskReceipt } from "@/lib/orders";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

export default async function PaymentPage({ params }: PageProps<"/checkout/status/[number]">) {
  const { number } = await params;
  const session = await requireSession(`/checkout/status/${number}`);
  const order = await db.order.findFirst({ where: { number, customerId: session.customerId }, include: { payments: { orderBy: { createdAt: "desc" } } } });
  if (!order) notFound();
  const pay = order.payments[0];
  const loc = order.collectionPointId ? (await getLocations().catch(() => [])).find((l) => l.id === order.collectionPointId) : undefined;
  const ready = order.readyAt ? order.readyAt.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Africa/Nairobi" }) : "Today";
  const collectLine = order.fulfilment === "COLLECT" ? `${ready} · ${loc?.name ?? "collection point"}` : "Delivery · next working day";

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <PaymentStatus
        number={order.number}
        total={order.total}
        phoneMasked={maskPhone(pay?.phone ?? order.contactPhone)}
        holdStartedAt={order.createdAt.toISOString()}
        initial={{
          state: order.state,
          payment: pay ? { status: pay.status, receipt: pay.mpesaReceipt ? maskReceipt(pay.mpesaReceipt) : null, resends: pay.resendCount } : null,
          holdExpiresAt: order.holdExpiresAt?.toISOString() ?? null,
        }}
        mock={isMockMode() && process.env.SITE_ENV !== "production"}
        collectLine={collectLine}
        retryHref={order.priceValidUntil ? `/orders/${order.number}/pay` : "/checkout"}
        icons={{ check: <Icon name="check" />, xmark: <Icon name="xmark" />, clock: <Icon name="clock" />, shield: <Icon name="shield-halved" /> }}
      />
    </div>
  );
}
