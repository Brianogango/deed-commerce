import "server-only";

import { ErpCommerceError } from "./commerce";

/**
 * One call to the ERP's commerce API (/api/public/v1/commerce). 404 → null;
 * other failures throw ErpCommerceError so callers can say "try again" without
 * leaking detail. Replies are unwrapped from { data } when the ERP wraps them.
 */
export async function erpCall<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  const res = await fetch(`${base}/api/public/v1/commerce${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch((e) => {
    throw new ErpCommerceError(`ERP request failed: ${method} ${path} (${(e as Error).message})`);
  });
  if (res.status === 404) return null as T;
  if (!res.ok) throw new ErpCommerceError(`ERP returned ${res.status} for ${method} ${path}`, res.status);
  const json = await res.json();
  return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
}

/** Short, plain text from the ERP: never markup, never unbounded. */
export function plainText(v: unknown, max = 300): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}
