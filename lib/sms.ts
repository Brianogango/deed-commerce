import "server-only";

import { isMockMode } from "./erp/client";
import { erpSendMessage } from "./erp/messages";

/**
 * Outgoing SMS. The store has no SMS account: texts go out through the ERP's
 * SMS channel (lib/erp/messages.ts). When the ERP doesn't send one (the test
 * ERP only texts numbers on its allow-list; a sample-catalogue site has no
 * ERP), a non-production site writes it to the server log and can show the
 * last sign-in code on screen, so the flow can still be tested. On the live
 * site a text that isn't sent is an error.
 */

const g = globalThis as unknown as { __deedLastSms?: Map<string, string> };
const lastCodes = (g.__deedLastSms ??= new Map());

/** True where texts really reach phones: the live site, on the ERP. Elsewhere the test banner says codes show on screen. */
export function smsConfigured(): boolean {
  return !isMockMode() && process.env.SITE_ENV === "production";
}

export async function sendSms(to: string, text: string, meta?: { code?: string }): Promise<void> {
  const r = await erpSendMessage({ channel: "sms", to, text });
  if (r.sent) {
    lastCodes.delete(to);
    return;
  }
  if (process.env.SITE_ENV === "production") throw new Error(`SMS not sent (${r.reason}${r.detail ? `: ${r.detail}` : ""}).`);
  console.info(`[sms:not-sent:${r.reason}] to ${to.slice(0, 7)}•••${to.slice(-3)}: ${text}`);
  if (meta?.code) lastCodes.set(to, meta.code);
}

/** Test sites only: the last code that wasn't sent to a number, so testers don't need a real phone. */
export function devLastCode(phone: string): string | undefined {
  if (process.env.SITE_ENV === "production") return undefined;
  return lastCodes.get(phone);
}
