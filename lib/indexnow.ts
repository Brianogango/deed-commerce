import "server-only";

import { absoluteUrl, site } from "./site";

/**
 * IndexNow (Phase 4, §17): tells Bing, Yandex and other participating search
 * engines which pages changed, so assistants quote today's price. Only from
 * the live, indexable site, and only with INDEXNOW_KEY set; the key is
 * published at /indexnow-key.txt.
 */

export const KEY_PATH = "/indexnow-key.txt";

export function indexNowKey(): string | null {
  const k = process.env.INDEXNOW_KEY?.trim();
  return k && /^[A-Za-z0-9-]{8,128}$/.test(k) ? k : null;
}

export async function submitUrls(urls: string[]): Promise<"sent" | "skipped" | "failed"> {
  const key = indexNowKey();
  const unique = [...new Set(urls)].slice(0, 10_000);
  if (!key || !site.indexable || !unique.length) return "skipped";
  const host = new URL(absoluteUrl("/")).host;
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: absoluteUrl(KEY_PATH), urlList: unique }),
      signal: AbortSignal.timeout(5000),
    });
    // 200 and 202 both mean accepted.
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
