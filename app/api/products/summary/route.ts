import { activeCampaign, availability, currentPrice, discountPct, productHref } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";

/** Minimal product summaries for recently viewed (Phase 4). Public catalogue data only. */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const all = new Map((await getProducts()).map((p) => [p.id, p]));
  const data = ids.flatMap((id) => {
    const p = all.get(id);
    if (!p) return [];
    const deal = activeCampaign(p);
    return [{
      id: p.id,
      name: p.unit ? `${p.name.split(" — ")[0]} · Grade ${p.unit.passport.grade}` : p.name,
      specs: p.keySpecs.slice(0, 3).join(" · "),
      href: productHref(p),
      price: currentPrice(p),
      deal: deal ? discountPct(deal) : undefined,
      available: availability(p).orderable,
    }];
  });
  return Response.json({ data }, { headers: { "Cache-Control": "public, max-age=60" } });
}
