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

const MAX_KEYS = 50_000;

/**
 * Keeps the table bounded without forgetting everyone at once (which would hand every visitor a
 * fresh allowance): visitors with nothing in the last day go first, then the least recently seen
 * who still have allowance left.
 */
function trim(now: number) {
  const longest = WINDOWS.at(-1)!.ms;
  for (const [k, times] of hits) if (!times.some((t) => t > now - longest)) hits.delete(k);
  // Visitors who have used up an allowance are kept: forgetting them would let them start again.
  const spent = (times: number[]) => WINDOWS.some((w) => times.filter((t) => t > now - w.ms).length >= w.max);
  for (const [k, times] of hits) {
    if (hits.size <= MAX_KEYS * 0.9) break;
    if (!spent(times)) hits.delete(k);
  }
}

export function allowMessage(key: string, now = Date.now()): { ok: true } | { ok: false; retryAt: number } {
  const longest = WINDOWS.at(-1)!.ms;
  const list = (hits.get(key) ?? []).filter((t) => t > now - longest);
  for (const w of WINDOWS) {
    const inWindow = list.filter((t) => t > now - w.ms);
    if (inWindow.length >= w.max) return { ok: false, retryAt: inWindow[0]! + w.ms };
  }
  list.push(now);
  hits.delete(key);
  hits.set(key, list);
  if (hits.size > MAX_KEYS) trim(now);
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
