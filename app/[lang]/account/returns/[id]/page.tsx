import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { MockReturnAdvance } from "@/components/MockReturnAdvance";
import { accountScope } from "@/lib/account";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { paidBy } from "@/lib/orders";
import { REASONS, type ReturnReason } from "@/lib/return-rules";

export const metadata: Metadata = { title: "Return", robots: { index: false } };

/** Return status (A3.3). States mirror the ERP return order (RMA). */
export default async function ReturnPage({ params }: PageProps<"/[lang]/account/returns/[id]">) {
  const { id } = await params;
  const { session, orderWhere } = await accountScope(`/account/returns/${id}`);
  const r = await db.returnRequest.findFirst({ where: { id, order: orderWhere }, include: { order: true, lines: { include: { orderItem: true } } } });
  if (!r) notFound();
  const refund = r.preferredResolution === "refund";
  const paid = await paidBy(r.orderId);
  const steps = refund ? ["Requested", "Approved", "Received", "Refunded"] : ["Requested", "Approved", "Received", "Replaced"];
  const at = { REQUESTED: 0, APPROVED: 1, RECEIVED: 2, REFUNDED: 3, REPLACED: 3, PARTLY_REFUNDED: 3, DECLINED: -1, CLOSED: 3 }[r.state];
  const message =
    r.state === "DECLINED"
      ? "We couldn't accept this return. We've sent the reason by SMS; contact us if you'd like to talk it through."
      : r.state === "REQUESTED"
        ? r.needsFinanceApproval && r.refundStatus === "AWAITING_APPROVAL"
          ? "Received. Refunds over KES 10,000 are approved by our Finance team; we'll SMS you, usually within one business day."
          : "Received. Our after-sales team will check it and SMS you."
        : r.state === "APPROVED"
          ? "Approved. Bring it to your collection point with its box and accessories, or we'll arrange to collect it."
          : r.state === "RECEIVED"
            ? refund
              ? "We have it and it checks out. Your refund is on its way."
              : "We have it and your replacement is being prepared."
            : refund
              ? paid.method === "card"
                ? "Refunded to your card. Your bank may take a few days to show it."
                : "Refunded to your M-Pesa."
              : "Your replacement is ready.";

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/returns" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h2">Return {r.number}</h2>
        <ol className="mini-steps" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} className={i < at || (i === at && i === steps.length - 1) ? "is-done" : i === at ? "is-now" : ""}>
              <span>{i < at || (i === at && i === steps.length - 1) ? <Icon name="check" /> : i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        <p className={`notice ${r.state === "DECLINED" ? "notice-error" : "notice-info"}`}>
          <Icon name={r.state === "APPROVED" ? "truck-fast" : "rotate-left"} />
          <span>{message}</span>
        </p>
        <dl className="outcome-rows card" style={{ marginTop: 16 }}>
          <div>
            <dt>Items</dt>
            <dd>{r.lines.map((l) => `${l.orderItem.name}${l.quantity > 1 ? ` × ${l.quantity}` : ""}`).join(", ")}</dd>
          </div>
          <div>
            <dt>Reason</dt>
            <dd>{REASONS[r.reason as ReturnReason]?.label ?? r.reason}</dd>
          </div>
          {refund ? (
            <>
              <div>
                <dt>Refund to</dt>
                <dd>{paid.method === "card" ? paid.label.replace(/^your /, "Your ") : `M-Pesa ${r.refundPhone ? maskPhone(r.refundPhone) : ""}`}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd>{formatKes(r.refundAmount ?? 0)}</dd>
              </div>
              <div>
                <dt>Credit note</dt>
                <dd>{r.creditNote ?? "issued when received"}</dd>
              </div>
            </>
          ) : (
            <div>
              <dt>Outcome</dt>
              <dd>Replacement from stock</dd>
            </div>
          )}
          <div>
            <dt>Order</dt>
            <dd>{r.order.number}</dd>
          </div>
        </dl>
        {isMockMode() && process.env.SITE_ENV !== "production" && !["REFUNDED", "REPLACED", "DECLINED"].includes(r.state) ? <MockReturnAdvance id={r.id} /> : null}
      </div>
    </div>
  );
}
