import { getProducts } from "@/lib/erp/client";
import { merchantFeedXml } from "@/lib/feeds";

// Refreshed hourly, and within seconds when the ERP signals a catalogue change (the catalog cache tag).
export const revalidate = 3600;

/** Google Merchant Center feed (Phase 4). Register this URL as a scheduled fetch in Merchant Center. */
export async function GET() {
  return new Response(merchantFeedXml(await getProducts()), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}
