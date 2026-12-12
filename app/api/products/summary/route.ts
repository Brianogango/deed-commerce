import { activeCampaign, availability, currentPrice, discountPct, modelKey, productHref } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";

/** Minimal product summaries for recently viewed (Phase 4). Public catalogue data only. */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12);
  const all = new Map((await getProducts()).map((p) => [p.id, p]));
  // Several tested units of one model viewed in a row show once (the most recent), and none of the
  // model the shopper is looking at now (exclude).
  const excluded = all.get(new URL(request.url).searchParams.get("exclude") ?? "");
  const seen = new Set(excluded ? [modelKey(excluded)] : []);
  // Saved items list every unit the shopper saved, even two of one model.
  const everyUnit = new URL(request.url).searchParams.get("all") === "1";
  const data = ids.flatMap((id) => {
    const p = all.get(id);
    if (!p || (!everyUnit && seen.has(modelKey(p)))) return [];
    seen.add(modelKey(p));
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
