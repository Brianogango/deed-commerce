import "server-only";

/**
 * Outgoing email. Set EMAIL_PROVIDER=resend with RESEND_API_KEY and EMAIL_FROM
 * (e.g. "Deed <no-reply@deed.co.ke>", on a domain verified in Resend). Until
 * then, like SMS, messages go to the server log and, on non-production sites,
 * the last code can be shown on screen so the flow can be tested.
 */

const g = globalThis as unknown as { __deedLastEmail?: Map<string, string> };
const lastCodes = (g.__deedLastEmail ??= new Map());

export function emailConfigured(): boolean {
  return process.env.EMAIL_PROVIDER === "resend" && Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export interface Email {
  to: string;
  subject: string;
  /** Plain text. Kept short; the HTML version is the same words in paragraphs. */
  text: string;
}

function html(text: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const linked = (s: string) => esc(s).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">${text
    .split(/\n{2,}/)
    .map((p) => `<p>${linked(p).replace(/\n/g, "<br>")}</p>`)
    .join("")}</div>`;
}

export async function sendEmail(mail: Email, meta?: { code?: string }): Promise<void> {
  if (!emailConfigured()) {
    if (process.env.SITE_ENV === "production" && process.env.EMAIL_PROVIDER) throw new Error(`EMAIL_PROVIDER "${process.env.EMAIL_PROVIDER}" is not set up (RESEND_API_KEY and EMAIL_FROM are needed).`);
    const [user, domain] = mail.to.split("@");
    console.info(`[email:dev] to ${user?.slice(0, 2)}•••@${domain}: ${mail.subject}\n${mail.text}`);
    if (meta?.code) lastCodes.set(mail.to.toLowerCase(), meta.code);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: html(mail.text) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Email not sent (${res.status}).`);
}

/** Alerts must never break the change they report: log and carry on. */
export async function sendEmailQuietly(mail: Email): Promise<void> {
  await sendEmail(mail).catch((e) => console.warn(`[email] alert not sent: ${(e as Error).message}`));
}

/** Development only: the last code emailed to an address, so testers don't need a real inbox. */
export function devLastEmailCode(email: string): string | undefined {
  if (emailConfigured() || process.env.SITE_ENV === "production") return undefined;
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
