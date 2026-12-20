import { sendWithRecovery } from "./read-retry";
import "server-only";

import { ErpCommerceError } from "./commerce";

/**
 * One call to the ERP's commerce API (/api/public/v1/commerce). 404 → null;
 * other failures throw ErpCommerceError so callers can say "try again" without
 * leaking detail. Replies are unwrapped from { data } when the ERP wraps them.
 */
export async function erpCall<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, body);
  if (res.status === 404) return null as T;
  if (!res.ok) throw new ErpCommerceError(`ERP returned ${res.status} for ${method} ${path}`, res.status);
  return unwrap<T>(await res.json());
}

/**
 * Like erpCall, but when the ERP refuses (404, 409, 422) its short reason comes
 * back to show the person, e.g. "DC-10482 isn't addressed to your point".
 * Anything else (auth, 5xx, network) still throws.
 */
export async function erpCallOrRefusal<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; status: number; error?: string }> {
  const res = await send(method, path, body);
  if (res.ok) return { ok: true, data: unwrap<T>(await res.json()) };
  if (res.status === 404 || res.status === 409 || res.status === 422) {
    const json = (await res.json().catch(() => null)) as { error?: unknown } | null;
    return { ok: false, status: res.status, error: plainText(json?.error, 200) };
  }
  throw new ErpCommerceError(`ERP returned ${res.status} for ${method} ${path}`, res.status);
}

async function send(method: "GET" | "POST", path: string, body?: unknown): Promise<Response> {
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  return sendWithRecovery(method, () => fetch(`${base}/api/public/v1/commerce${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  })).catch((e) => {
    throw new ErpCommerceError(`ERP request failed: ${method} ${path} (${(e as Error).message})`);
  });
}

function unwrap<T>(json: unknown): T {
  return (json && typeof json === "object" && "data" in json ? (json as { data: unknown }).data : json) as T;
}

/** Short, plain text from the ERP: never markup, never unbounded. */
export function plainText(v: unknown, max = 300): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}
