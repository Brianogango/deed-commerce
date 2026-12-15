import { connection } from "next/server";
import { getProducts } from "@/lib/erp/client";
import { merchantFeedXml } from "@/lib/feeds";

// Refreshed hourly, and within seconds when the ERP signals a catalogue change (the catalog cache tag).

/** Google Merchant Center feed (Phase 4). Register this URL as a scheduled fetch in Merchant Center. */
export async function GET() {
  // Made on request, not at build, so the build needs no ERP; the catalogue fetch itself stays cached for an hour (lib/erp/client).
  await connection();
  return new Response(merchantFeedXml(await getProducts()), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" } });
}
