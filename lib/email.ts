import "server-only";

import { erpSendMessage } from "./erp/messages";

/**
 * Outgoing email. The store has no mailbox or email provider of its own: every
 * email goes out through the ERP (lib/erp/messages.ts), from the company
 * mailbox set up there and on Deed's letterhead. When the ERP doesn't send one
 * (the test ERP only emails addresses on its allow-list; a sample-catalogue
 * site has no ERP), a non-production site writes it to the server log and can
 * show the last code on screen. On the live site an email that isn't sent is
 * an error.
 */

const g = globalThis as unknown as { __deedLastEmail?: Map<string, string> };
const lastCodes = (g.__deedLastEmail ??= new Map());

export interface Email {
  to: string;
  subject: string;
  /** Plain text, kept short. The ERP sets it in its branded email frame; only links to the store are clickable. */
  text: string;
}

export async function sendEmail(mail: Email, meta?: { code?: string }): Promise<void> {
  const r = await erpSendMessage({ channel: "email", to: mail.to, subject: mail.subject, text: mail.text });
  if (r.sent) {
    lastCodes.delete(mail.to.toLowerCase());
    return;
  }
  if (process.env.SITE_ENV === "production") throw new Error(`Email not sent (${r.reason}${r.detail ? `: ${r.detail}` : ""}).`);
  const [user, domain] = mail.to.split("@");
  console.info(`[email:not-sent:${r.reason}] to ${user?.slice(0, 2)}•••@${domain}: ${mail.subject}\n${mail.text}`);
  if (meta?.code) lastCodes.set(mail.to.toLowerCase(), meta.code);
}

/** Alerts must never break the change they report: log and carry on. */
export async function sendEmailQuietly(mail: Email): Promise<void> {
  await sendEmail(mail).catch((e) => console.warn(`[email] alert not sent: ${(e as Error).message}`));
}

/** Test sites only: the last code that wasn't emailed to an address, so testers don't need a real inbox. */
export function devLastEmailCode(email: string): string | undefined {
  if (process.env.SITE_ENV === "production") return undefined;
  return lastCodes.get(email.toLowerCase());
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normaliseEmail(raw: unknown): string | null {
  const e = String(raw ?? "").trim().toLowerCase().slice(0, 200);
  return EMAIL_RE.test(e) ? e : null;
}

/** "ja•••@gmail.com" for showing an address back to its owner. */
export function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 2)}•••@${domain}`;
}
