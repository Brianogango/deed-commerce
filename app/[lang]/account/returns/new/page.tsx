import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { ReturnForm } from "@/components/ReturnForm";
import { accountScope } from "@/lib/account";
import { maskPhone } from "@/lib/auth/tokens";
import { formatDate } from "@/lib/format";
import { exchangeableDevices } from "@/lib/exchanges";
import { loadReturnable } from "@/lib/returns";

export const metadata: Metadata = { title: "Return an item", robots: { index: false } };

export default async function NewReturnPage({ searchParams }: PageProps<"/[lang]/account/returns/new">) {
  const raw = (await searchParams).order;
  const number = typeof raw === "string" ? raw : "";
  const { session, orderWhere } = await accountScope(`/account/returns/new?order=${number}`);
  const data = number ? await loadReturnable(orderWhere, number) : null;
  // A device from this order that can still be exchanged (A3.12).
  const exchangeItem = data ? (await exchangeableDevices(orderWhere)).find((d) => d.order.number === number && d.eligibility.eligible)?.item.id : undefined;

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/returns" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h2" style={{ marginBottom: 6 }}>
          Return an item
        </h2>
        {!data ? (
          <p className="t-body2">
            Choose an order from <Link href="/account/orders">your orders</Link> to start a return.
          </p>
        ) : !data.handedOverAt ? (
          <p className="t-body2">
            Order {data.order.number} hasn&apos;t reached you yet. You can ask for a return once you have it; to cancel before then, contact us.
          </p>
        ) : (
          <>
            <p className="t-small t-muted" style={{ marginBottom: 18 }}>
              Order {data.order.number} · received {formatDate(data.handedOverAt)}
            </p>
            <ReturnForm
              order={data.order.number}
              refundTo={data.paidByCard ? data.cardLabel : `M-Pesa ${maskPhone(data.refundPhone)}`}
              exchangeHref={exchangeItem ? `/account/exchange?item=${exchangeItem}` : undefined}
              icon={<Icon name="box-open" />}
              lines={data.lines.map((l) => ({
                id: l.item.id,
                name: l.item.name,
                detail: l.eligibility.until ? `Eligible until ${formatDate(l.eligibility.until)}` : "",
                maxQty: l.maxQty,
                eligible: l.eligibility.eligible,
                why: l.eligibility.why,
                reasons: l.eligibility.reasons,
                newItem: l.item.sellingMode === "NEW_STOCKED",
                unitPrice: l.item.unitPrice,
              }))}
            />
            {data.lines.some((l) => l.eligibility.warrantyRoute) ? (
              <p className="t-small t-muted" style={{ marginTop: 14 }}>
                Past the return window? Faults are covered by the warranty: <Link href="/account/warranty">make a claim</Link>.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
