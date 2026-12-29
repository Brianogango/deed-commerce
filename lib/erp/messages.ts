import "server-only";

import { isMockMode } from "./client";

/**
 * The store has no email, SMS or WhatsApp account of its own. Every message
 * (sign-in codes, order updates, alerts) is handed to the ERP, which sends it
 * through the channels set up there: POST /messages. One sender, one set of
 * credentials, and the test ERP's "no messages to customers" rule covers the
 * store too.
 */
export type MessageChannel = "sms" | "email" | "whatsapp";

export type ErpSendResult =
  | { sent: true }
  /**
   * no_erp: sample-catalogue site, nothing to send through. test_erp: the test ERP
   * doesn't message this recipient. unreachable / failed / rate_limited: not sent.
   */
  | { sent: false; reason: "no_erp" | "test_erp" | "rate_limited" | "failed" | "unreachable"; detail?: string };

export async function erpSendMessage(m: { channel: MessageChannel; to: string; text: string; subject?: string }): Promise<ErpSendResult> {
  if (isMockMode()) return { sent: false, reason: "no_erp" };
  const base = process.env.ERP_BASE_URL!.replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/public/v1/commerce/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.ERP_API_KEY ?? ""}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(m),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as { sent?: unknown; reason?: unknown; detail?: unknown; error?: unknown } | null;
    if (res.ok && json?.sent === true) return { sent: true };
    if (res.ok && json?.sent === false) {
      const reason = json.reason === "test_erp" || json.reason === "rate_limited" ? json.reason : "failed";
      return { sent: false, reason, detail: typeof json.detail === "string" ? json.detail.slice(0, 200) : undefined };
    }
    return { sent: false, reason: "failed", detail: `ERP answered ${res.status}${typeof json?.error === "string" ? `: ${json.error.slice(0, 160)}` : ""}` };
  } catch (e) {
    return { sent: false, reason: "unreachable", detail: (e as Error).message.slice(0, 200) };
  }
}
