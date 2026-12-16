import "server-only";

/**
 * Simple sliding-window limits for public lookups (warranty check, repair
 * tracking), so they can't be used to sweep serial numbers or guess phone
 * numbers. Kept per server process; each instance enforces its own share.
 */
export interface Window {
  ms: number;
  max: number;
}

const g = globalThis as unknown as { __deedLimits?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__deedLimits ??= new Map());

/** True when any window is already full, without counting a try (to count only failures, call allow() after one). */
export function full(key: string, windows: Window[], now = Date.now()): boolean {
  const list = hits.get(key) ?? [];
  return windows.some((w) => list.filter((t) => t > now - w.ms).length >= w.max);
}

/** Counts this try against every window; refuses (without counting) once a window is full. */
export function allow(key: string, windows: Window[], now = Date.now()): { ok: true } | { ok: false; retryAt: number } {
  const longest = Math.max(...windows.map((w) => w.ms));
  const list = (hits.get(key) ?? []).filter((t) => t > now - longest);
  for (const w of windows) {
    const inWindow = list.filter((t) => t > now - w.ms);
    if (inWindow.length >= w.max) return { ok: false, retryAt: inWindow[0]! + w.ms };
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 50_000) hits.clear();
  return { ok: true };
}
