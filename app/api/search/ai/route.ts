import { assistantMode } from "@/lib/ai/assistant";
import { allowMessage, sameOrigin } from "@/lib/ai/limits";
import { aiSearch, isCached, MAX_QUERY } from "@/lib/ai/search";
import { requestMeta } from "@/lib/auth/request";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * AI search (lib/ai/search.ts): what a plain-words search was understood as, up to four picks with a
 * reason each, and searches to try next. Called by the search page after its keyword results are on
 * screen, so a slow or failed answer never holds the page up.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const body = (await req.json().catch(() => null)) as { q?: unknown; lang?: unknown } | null;
  const lang = body?.lang === "sw" ? "sw" : "en";
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  if (q.length < 2 || q.length > MAX_QUERY) return json({ error: "query" }, 400);
  if (assistantMode() === "off") return json({ error: "unavailable" }, 503);

  // A search someone else just made is answered from memory and doesn't use up the visitor's allowance.
  if (!isCached(q, lang)) {
    const { ip } = await requestMeta();
    const allowed = allowMessage(`search:${ip ?? "unknown"}`);
    if (!allowed.ok) return json({ error: "rate_limited", retryAt: allowed.retryAt }, 429);
  }

  const result = await aiSearch(q, lang);
  return result ? json(result) : json({ error: "unavailable" }, 503);
}
