import "server-only";

/**
 * Messages per visitor, so the assistant can't be used as a free AI service.
 * Kept per server process; each instance enforces its own share.
 */
const WINDOWS = [
  { ms: 10 * 60_000, max: 20 },
  { ms: 24 * 3600_000, max: 120 },
];
const g = globalThis as unknown as { __deedAiHits?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__deedAiHits ??= new Map());

export function allowMessage(key: string, now = Date.now()): { ok: true } | { ok: false; retryAt: number } {
  const longest = WINDOWS.at(-1)!.ms;
  const list = (hits.get(key) ?? []).filter((t) => t > now - longest);
  for (const w of WINDOWS) {
    const inWindow = list.filter((t) => t > now - w.ms);
    if (inWindow.length >= w.max) return { ok: false, retryAt: inWindow[0]! + w.ms };
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 50_000) hits.clear();
  return { ok: true };
}

/** Only this site's own pages may call the assistant. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return false;
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
