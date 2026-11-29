import type { RouteStep } from "@/lib/business/routing";
import { currentStep } from "@/lib/business/routing";
import { db } from "@/lib/db";

/** Confirms an approver's decision after the redirect (A4.3). Read from the DB, so the query string can't invent an outcome. */
export async function DecidedNotice({ organisationId, number }: { organisationId: string; number?: string }) {
  if (!number || !/^PR-\d{4,}$/.test(number)) return null;
  const req = await db.purchaseRequest.findFirst({ where: { organisationId, number } });
  if (!req) return null;
  const route = req.route as unknown as RouteStep[];
  const next = route[currentStep(route)];
  const text =
    req.state === "ordered"
      ? `${req.number} approved. Order ${req.orderNumber} sent to Deed on company credit.`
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
