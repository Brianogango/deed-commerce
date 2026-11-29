import "server-only";

/**
 * Outgoing SMS. Choosing the SMS provider is a Phase 2 operations task (§18.3);
 * until SMS_PROVIDER is set, messages are written to the server log and, on
 * non-production sites only, the last sign-in code can be shown on screen so
 * the flow can be tested.
 */

const g = globalThis as unknown as { __deedLastSms?: Map<string, string> };
const lastCodes = (g.__deedLastSms ??= new Map());

export function smsConfigured(): boolean {
  return Boolean(process.env.SMS_PROVIDER);
}

export async function sendSms(to: string, text: string, meta?: { code?: string }): Promise<void> {
  if (!smsConfigured()) {
    if (process.env.SITE_ENV === "production") throw new Error("SMS_PROVIDER is not configured.");
    console.info(`[sms:dev] to ${to.slice(0, 7)}•••${to.slice(-3)}: ${text}`);
    if (meta?.code) lastCodes.set(to, meta.code);
    return;
  }
  // TODO(phase 2 ops): call the chosen SMS provider here (Africa's Talking, Safaricom, etc.).
  throw new Error(`SMS provider "${process.env.SMS_PROVIDER}" is not implemented yet.`);
}

/** Development only: the last code sent to a number, so testers don't need a real phone. */
export function devLastCode(phone: string): string | undefined {
  if (smsConfigured() || process.env.SITE_ENV === "production") return undefined;
  return lastCodes.get(phone);
}
