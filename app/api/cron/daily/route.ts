import { timingSafeEqual } from "node:crypto";

import { sendReviewRequests } from "@/lib/reviews";
import { checkPriceAlerts, checkStockAlerts } from "@/lib/saved";

/**
 * Daily job (Phase 4), called by the host's scheduler with
 * `Authorization: Bearer $CRON_SECRET`: review requests after collection,
 * and a safety-net check of price alerts in case a catalog event was missed.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return Response.json({ error: "unauthorised" }, { status: 401 });
  }
  const [reviewRequests, priceAlerts, stockAlerts] = await Promise.all([sendReviewRequests(), checkPriceAlerts(), checkStockAlerts()]);
  return Response.json({ ok: true, reviewRequests, priceAlerts, stockAlerts });
}
