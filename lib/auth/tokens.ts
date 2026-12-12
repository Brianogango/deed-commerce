import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { nationalPhone } from "../phone";

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Session and cart tokens are stored only as hashes; the raw value lives in the cookie. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Six-digit sign-in code. */
export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function otpSecret(): string {
  const s = process.env.OTP_SECRET;
  if (s) return s;
  if (process.env.SITE_ENV === "production") throw new Error("OTP_SECRET is not set.");
  return "development-only-otp-secret";
}

/** A short signature for links and cookies that grant access to one thing (e.g. a guest's order). */
export function signValue(value: string): string {
  return createHmac("sha256", otpSecret()).update(`sign:${value}`).digest("base64url").slice(0, 24);
}

export function hashCode(phone: string, code: string): string {
  return createHmac("sha256", otpSecret()).update(`${phone}:${code}`).digest("hex");
}

export function codesMatch(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "07•• ••• 214" for showing a number back to its owner. */
export function maskPhone(e164: string): string {
  const national = nationalPhone(e164);
  return `${national.slice(0, 2)}•• ••• ${national.slice(-3)}`;
}
