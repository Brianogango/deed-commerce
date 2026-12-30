import type { BizOrder, Company } from "../erp/business";
import { KES_NUMBER } from "../format";

/**
 * What the approver sees once the last approval places the order. Built from how
 * the company pays and from what the ERP says about the order now, never from a
 * fixed sentence: an upfront company hears about its proforma (only once the
 * ERP has issued one), a credit company about its credit.
 */
export function orderPlacedMessage(input: {
  requestNumber: string;
  orderNumber: string;
  paymentMethod: string;
  /** The order as the ERP lists it; null when the ERP couldn't be read just now. */
  order: Pick<BizOrder, "status" | "payment" | "total"> | null;
  company: (Pick<Company, "creditLimit" | "creditUsed"> & Partial<Pick<Company, "creditBasis" | "overdue">>) | null;
}): string {
  const { requestNumber: pr, orderNumber: n, order } = input;
  if (order?.status === "cancelled") return `${pr} approved, but Deed has since cancelled order ${n}. Nothing is owed for it.`;
  if (input.paymentMethod === "upfront") {
    if (order?.status === "awaiting_payment" && order.payment?.proforma) {
      return `${pr} approved. Deed issued proforma ${order.payment.proforma} for KES ${KES_NUMBER.format(order.payment.amount)}. Pay it under Orders and LPOs.`;
    }
    if (order?.status === "preparing" || order?.status === "delivered" || order?.status === "partly_delivered") return `${pr} approved. Order ${n} is paid and Deed is preparing it.`;
    if (order?.status === "expired") return `${pr} approved, but the proforma for order ${n} expired unpaid. Deed will send a new one.`;
    if (order?.status === "awaiting_quote") return `${pr} approved and sent to Deed as order ${n}. Deed is confirming the prices; you can pay once Deed issues the proforma.`;
    return `${pr} approved and sent to Deed as order ${n}. We'll confirm the proforma shortly; it appears under Orders and LPOs.`;
  }
  const c = input.company;
  // creditBasis: "period" has no limit, "amount" has no due-date stop; missing means both.
  const limited = Boolean(c && c.creditBasis !== "period" && c.creditLimit > 0);
  // Held for an overdue invoice, not for the limit: credit by period only, or the order fits and something is overdue.
  const overdueHold = Boolean(c && c.creditBasis !== "amount" && (c.overdue ?? 0) > 0 && (!limited || c.creditLimit - c.creditUsed >= (order?.total ?? 0)));
  const credit = c && limited ? ` (KES ${KES_NUMBER.format(c.creditUsed)} of ${KES_NUMBER.format(c.creditLimit)} used)` : "";
  if (order?.status === "awaiting_credit_approval") {
    if (overdueHold || (c && c.creditBasis === "period")) return `${pr} approved. An invoice is past its due date, so Deed's finance team confirms order ${n} first.`;
    return `${pr} approved. Order ${n} is over the credit left${credit}, so Deed's finance team confirms it first.`;
  }
  return `${pr} approved. Order ${n} sent to Deed on your company credit${credit}.`;
}
