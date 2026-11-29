import { revalidateTag } from "next/cache";

import { CACHE_TAGS } from "@/lib/erp/client";
import { SIGNATURE_HEADER, verifySignature } from "@/lib/erp/signature";

/**
 * Signed ERP webhooks (§2, §11). The ERP tells the store about changes;
 * the store expires the matching cached pages so customers (and AI
 * assistants) see today's price within seconds.
 *
 * Body: { "id": "evt_…", "type": "catalog.changed", "data": { "product_ids": ["…"] } }
 *
 * Phase 1 handles catalog.changed and menu.changed. Payment, order, refund and
 * plan events arrive from Phase 2 and must be applied exactly once using the
 * WebhookLog table (prisma/schema.prisma); until then they are acknowledged
 * and ignored.
 */

// Correctness over speed: after a price change, no one should be served the old price.
const EXPIRE_NOW = { expire: 0 };

export async function POST(request: Request) {
  const raw = await request.text();
  const check = verifySignature(request.headers.get(SIGNATURE_HEADER), raw, process.env.ERP_WEBHOOK_SECRET);
  if (!check.ok) {
    console.warn(`[webhook] rejected: ${check.reason}`);
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }

  let event: { id?: unknown; type?: unknown; data?: { product_ids?: unknown } };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (typeof event.type !== "string") return Response.json({ error: "missing event type" }, { status: 400 });

  const id = typeof event.id === "string" ? event.id : "unknown";
  switch (event.type) {
    case "catalog.changed": {
      const ids = Array.isArray(event.data?.product_ids) ? event.data.product_ids.filter((x): x is string => typeof x === "string") : [];
      // The product list carries every price and stock level, so the whole catalogue tag is expired;
      // the per-product tags make sure detail fetches for these ids are refreshed too.
      revalidateTag(CACHE_TAGS.catalog, EXPIRE_NOW);
      for (const pid of ids.slice(0, 500)) revalidateTag(CACHE_TAGS.product(pid), EXPIRE_NOW);
      console.info(`[webhook] ${id} catalog.changed (${ids.length} products)`);
      return Response.json({ ok: true, applied: "catalog.changed" });
    }
    case "menu.changed":
      revalidateTag(CACHE_TAGS.menu, EXPIRE_NOW);
      console.info(`[webhook] ${id} menu.changed`);
      return Response.json({ ok: true, applied: "menu.changed" });
    case "payment.booked":
    case "payment.failed":
    case "order.status_changed":
    case "refund.completed":
    case "plan.updated":
      console.info(`[webhook] ${id} ${event.type} acknowledged (handled from Phase 2)`);
      return Response.json({ ok: true, applied: false }, { status: 202 });
    default:
      console.warn(`[webhook] ${id} unknown event type ${event.type}`);
      return Response.json({ ok: true, applied: false }, { status: 202 });
  }
}
