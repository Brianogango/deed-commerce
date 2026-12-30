import "server-only";

import { isMockMode } from "./erp/client";
import { erpSendMessage } from "./erp/messages";

/**
 * Outgoing SMS. The store has no SMS account: texts go out through the ERP's
 * SMS channel (lib/erp/messages.ts). When the ERP doesn't send one (the test
 * ERP only texts numbers on its allow-list; a sample-catalogue site has no
 * ERP), a non-production site writes it to the server log, where only someone
 * on the server can read it. A code is never shown on the page: this site is
 * on the public internet, and a code on screen would let anyone sign in as
 * any phone number. On the live site a text that isn't sent is an error.
 */

/** Only the test runner keeps an unsent code, so the tests can finish a sign-in. A running site never does. */
const UNDER_TEST = Boolean(process.env.VITEST);
const lastCodes = new Map<string, string>();

/** True where texts really reach phones: the live site, on the ERP. Elsewhere the test banner says who gets them. */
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
  if (UNDER_TEST && meta?.code) lastCodes.set(to, meta.code);
}

/**
 * Automated tests only: the last code that wasn't sent to a number. On a running
 * site (test or live) this is always empty, and no page reads it.
 */
export function devLastCode(phone: string): string | undefined {
  return UNDER_TEST ? lastCodes.get(phone) : undefined;
}
