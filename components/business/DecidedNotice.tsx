import { orderPlacedMessage } from "@/lib/business/approval-message";
import type { RouteStep } from "@/lib/business/routing";
import { currentStep } from "@/lib/business/routing";
import { db } from "@/lib/db";
import { getCompany, getOrders } from "@/lib/erp/business";

/** Confirms an approver's decision after the redirect (A4.3). Read from the DB, so the query string can't invent an outcome. */
export async function DecidedNotice({ organisationId, number }: { organisationId: string; number?: string }) {
  if (!number || !/^PR-\d{4,}$/.test(number)) return null;
  const req = await db.purchaseRequest.findFirst({ where: { organisationId, number } });
  if (!req) return null;
  const route = req.route as unknown as RouteStep[];
  const next = route[currentStep(route)];
  const text =
    req.state === "ordered" && req.orderNumber
      ? await placedText(organisationId, req.number, req.orderNumber, req.paymentMethod)
      : req.state === "declined"
        ? `${req.number} declined. The requester sees this on their Requests page.`
        : next?.status === "asked"
          ? `Question on ${req.number} sent to the requester.`
          : `${req.number} approved. It moves to ${next?.approverName ?? "the next approver"} (${next?.position}).`;
  return (
    <p className={`notice ${req.state === "declined" ? "notice-info" : "notice-success"}`} role="status" style={{ marginBottom: 16 }}>
      <span>{text}</span>
    </p>
  );
}

/** From the company's payment terms and the order as the ERP has it now (it may not have issued the proforma). */
async function placedText(organisationId: string, requestNumber: string, orderNumber: string, paymentMethod: string) {
  const org = await db.organisation.findUnique({ where: { id: organisationId }, select: { erpCompanyId: true } });
  const id = org?.erpCompanyId;
  // The ERP not answering just now is "we'll confirm shortly", never made-up payment details.
  const [orders, company] = id ? await Promise.all([getOrders(id).catch(() => null), paymentMethod === "upfront" ? null : getCompany(id).catch(() => null)]) : [null, null];
  const order = orders?.find((o) => o.orderNumber === orderNumber) ?? null;
  return orderPlacedMessage({ requestNumber, orderNumber, paymentMethod, order, company });
}
