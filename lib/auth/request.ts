import "server-only";

import { headers } from "next/headers";

export async function requestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent") };
}

/** Only same-site paths are allowed as a post-sign-in destination. */
export function safeNext(raw: unknown, fallback = "/account"): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  return raw.slice(0, 300);
}

/** Signing in on the way to paying (from checkout), so the sign-in pages can say so. */
export function isCheckout(next: string): boolean {
  return /^\/(sw\/)?checkout(\/|\?|$)/.test(next);
}
