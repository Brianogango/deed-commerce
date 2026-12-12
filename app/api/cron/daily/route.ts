import { timingSafeEqual } from "node:crypto";

import { syncMissingErpContacts } from "@/lib/erp-contact";
import { sendReviewRequests } from "@/lib/reviews";
import { checkPriceAlerts, checkStockAlerts } from "@/lib/saved";

/**
 * Daily job (Phase 4), called by the host's scheduler with
 * `Authorization: Bearer $CRON_SECRET`: review requests after collection,
 * a safety-net check of price alerts in case a catalog event was missed, and
 * store accounts the ERP's Contacts haven't received yet (it was unreachable at sign-up).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return Response.json({ error: "unauthorised" }, { status: 401 });
  }
  const [reviewRequests, priceAlerts, stockAlerts, erpContacts] = await Promise.all([sendReviewRequests(), checkPriceAlerts(), checkStockAlerts(), syncMissingErpContacts().catch(() => 0)]);
  return Response.json({ ok: true, reviewRequests, priceAlerts, stockAlerts, erpContacts });
}
