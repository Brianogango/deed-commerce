import { SIGNATURE_HEADER, verifySignature } from "@/lib/erp/signature";
import { pendingForModeration } from "@/lib/reviews";

/**
 * The ERP's moderation queue reads pending reviews here (§12). The request is
 * signed like webhooks, over the path and query, so only the ERP can read it.
 * Decisions come back as the signed `review.moderated` webhook.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const check = verifySignature(request.headers.get(SIGNATURE_HEADER), `${url.pathname}${url.search}`, process.env.ERP_WEBHOOK_SECRET);
  if (!check.ok) return Response.json({ error: "invalid signature" }, { status: 401 });
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") ?? 100) || 100));
  return Response.json({ data: await pendingForModeration(limit) }, { headers: { "Cache-Control": "private, no-store" } });
}
