import { SIGNATURE_HEADER, verifySignature } from "@/lib/erp/signature";
import { listSearchMisses } from "@/lib/search-misses";

/**
 * The ERP reads searches that found nothing here (E-commerce › Catalogue › Searches).
 * Signed like the review queue, over the path and query, so only the ERP can read it.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const check = verifySignature(request.headers.get(SIGNATURE_HEADER), `${url.pathname}${url.search}`, process.env.ERP_WEBHOOK_SECRET);
  if (!check.ok) return Response.json({ error: "invalid signature" }, { status: 401 });
  const days = Math.min(365, Math.max(1, Number(url.searchParams.get("days") ?? 30) || 30));
  const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") ?? 200) || 200));
  return Response.json({ data: await listSearchMisses(days, limit) }, { headers: { "Cache-Control": "private, no-store" } });
}
